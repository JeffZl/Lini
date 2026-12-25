import type { Alarm, AlarmLevel, Symptom } from '@/model/desk'
import type { Segment } from '@/model/history'
import type { LineSignal, MachineSignal } from '@/model/signals'
import type { StopHistory } from './history'
import type { MachineRules, Rules } from './rules'

/** What each machine did in the last minutes, as far as the rules need it. */
export interface Watch {
  runningMinutes: number
  /** Minutes in a row past the warning limit, for each reading. */
  hot: number[]
  /** Good and rejected counters of the last running minutes. */
  counters: [number, number][]
  /** Minutes in a row in which a station stood still while the others worked. */
  stationMinutes: number
  calmMinutes: number
}

export interface AlarmBook {
  alarms: Alarm[]
  /** One for each machine, and a last one for the line as a whole. */
  watches: Watch[]
}

const keepFor = 7 * 24 * 3600

export const createAlarmBook = (rules: Rules): AlarmBook => ({
  alarms: [],
  watches: [...rules.machines, undefined].map((machine) => ({
    runningMinutes: 0,
    hot: machine?.readings.map(() => 0) ?? [],
    counters: [],
    stationMinutes: 0,
    calmMinutes: 0,
  })),
})

/** Checks all rules. Call once for every simulated minute. */
export function observeAlarms(
  book: AlarmBook,
  history: StopHistory,
  rules: Rules,
  signal: LineSignal,
) {
  const time = signal.time + 1
  rules.machines.forEach((machine, row) => {
    const own = signal.machines[row]
    const watch = book.watches[row]
    if (!own || !watch) return
    const symptoms = [
      ...readingSymptoms(machine, own, watch, rules),
      ...rejectSymptoms(own, watch, rules),
      ...stationSymptoms(machine, own, watch, rules),
    ]
    const stop = ownStop(history, row, time, rules)
    if (stop) symptoms.push({ kind: 'stopped', state: stop.state })
    update(book, watch, rules, {
      machineId: machine.id,
      time,
      symptoms,
      chainId: stop?.chainId ?? null,
      running: own.state === 'running',
    })
  })

  const lineWatch = book.watches.at(-1)
  const chainId = lineStop(history, time, rules)
  if (lineWatch) {
    update(book, lineWatch, rules, {
      machineId: null,
      time,
      symptoms: chainId ? [{ kind: 'stopped', state: 'down' }] : [],
      chainId,
      running: signal.machines.some(({ state }) => state === 'running'),
    })
  }
  book.alarms = book.alarms.filter(
    ({ resolvedAt }) => resolvedAt === null || resolvedAt > time - keepFor,
  )
}

function readingSymptoms(
  machine: MachineRules,
  own: MachineSignal,
  watch: Watch,
  rules: Rules,
): Symptom[] {
  const running = own.state === 'running'
  watch.runningMinutes = running ? watch.runningMinutes + 1 : 0
  return machine.readings.flatMap((reading, index): Symptom[] => {
    const value = own.readings[index] ?? reading.normal
    const { warnLow, warnHigh } = reading
    const limit = value >= warnHigh ? warnHigh : value <= warnLow ? warnLow : undefined
    const counts = running && limit !== undefined && watch.runningMinutes > reading.warmUpMinutes
    const minutes = counts ? (watch.hot[index] ?? 0) + 1 : 0
    watch.hot[index] = minutes
    return counts && minutes >= rules.alarms.readingMinutes
      ? [{ kind: 'reading', readingId: reading.id, value, limit }]
      : []
  })
}

function rejectSymptoms(own: MachineSignal, watch: Watch, rules: Rules): Symptom[] {
  if (own.state !== 'running') {
    watch.counters = []
    return []
  }
  const { rejectMinutes, rejectShare } = rules.alarms
  watch.counters.push([own.good, own.rejected])
  if (watch.counters.length <= rejectMinutes) return []
  const [good, rejected] = watch.counters.shift() ?? [0, 0]
  const thrownAway = own.rejected - rejected
  const made = own.good - good + thrownAway
  const share = made > 0 ? thrownAway / made : 0
  return share > rejectShare ? [{ kind: 'rejects', share }] : []
}

function stationSymptoms(
  { stations }: MachineRules,
  { stationsOut }: MachineSignal,
  watch: Watch,
  rules: Rules,
): Symptom[] {
  // When all of them stand still the machine itself has stopped.
  watch.stationMinutes = stationsOut > 0 && stationsOut < stations ? watch.stationMinutes + 1 : 0
  return watch.stationMinutes >= rules.alarms.stationMinutes
    ? [{ kind: 'stations', out: stationsOut, of: stations }]
    : []
}

const isPlanned = ({ changeover, service }: Segment) => changeover || service

/** The stop a machine caused itself. Waiting for another machine is not its own problem. */
function ownStop({ machines, chains }: StopHistory, row: number, time: number, rules: Rules) {
  const segments = machines[row]?.segments ?? []
  const current = segments.at(-1)
  if (!current?.chainId || isPlanned(current)) return undefined
  const causeId = chains.find(({ id }) => id === current.chainId)?.causeId
  const cause = segments.find(({ id }) => id === causeId)
  if (!cause || isPlanned(cause) || time - cause.start < rules.alarms.stoppedMinutes * 60) {
    return undefined
  }
  return { state: current.state, chainId: current.chainId }
}

function lineStop({ machines, chains }: StopHistory, time: number, rules: Rules): string | null {
  for (const { segments } of machines) {
    const current = segments.at(-1)
    if (!current?.chainId || current.state !== 'down') continue
    const chain = chains.find(({ id }) => id === current.chainId)
    if (chain?.causeId === null && time - current.start >= rules.alarms.stoppedMinutes * 60) {
      return chain.id
    }
  }
  return null
}

interface Finding {
  machineId: string | null
  time: number
  symptoms: Symptom[]
  chainId: string | null
  running: boolean
}

function update(book: AlarmBook, watch: Watch, rules: Rules, finding: Finding) {
  const { machineId, time, symptoms, chainId, running } = finding
  const open = book.alarms.find(
    (alarm) => alarm.machineId === machineId && alarm.state !== 'resolved',
  )
  if (symptoms.length === 0) {
    if (!open || !running) return
    watch.calmMinutes++
    if (watch.calmMinutes < rules.alarms.calmMinutes) return
    open.state = 'resolved'
    open.resolvedAt = time
    return
  }

  watch.calmMinutes = 0
  const level: AlarmLevel = symptoms.some(
    (symptom) => symptom.kind === 'stopped' && symptom.state === 'down',
  )
    ? 'critical'
    : 'warning'
  if (!open) {
    book.alarms.push({
      id: `${machineId ?? 'line'}-${time}`,
      machineId,
      level,
      state: 'active',
      symptoms,
      openedAt: time,
      acknowledgedAt: null,
      resolvedAt: null,
      chainId,
    })
    return
  }
  open.symptoms = merge(open.symptoms, symptoms)
  open.chainId = chainId ?? open.chainId
  if (level === 'critical' && open.level === 'warning') {
    // It got worse, so having seen the warning is no longer enough.
    open.level = 'critical'
    open.state = 'active'
    open.acknowledgedAt = null
  }
}

/** Keeps every symptom once, with the worst value seen. */
function merge(known: Symptom[], found: Symptom[]): Symptom[] {
  const merged = [...known]
  for (const symptom of found) {
    const index = merged.findIndex((other) => sameKind(other, symptom))
    const before = merged[index]
    if (!before) merged.push(symptom)
    else merged[index] = worse(before, symptom)
  }
  return merged
}

const sameKind = (a: Symptom, b: Symptom) =>
  a.kind === 'reading' && b.kind === 'reading' ? a.readingId === b.readingId : a.kind === b.kind

function worse(before: Symptom, now: Symptom): Symptom {
  if (before.kind === 'reading' && now.kind === 'reading') {
    return Math.abs(now.value - now.limit) > Math.abs(before.value - before.limit) ? now : before
  }
  if (before.kind === 'rejects' && now.kind === 'rejects') {
    return now.share > before.share ? now : before
  }
  if (before.kind === 'stations' && now.kind === 'stations') {
    return now.out > before.out ? now : before
  }
  return before
}
