import { execute } from '@/engine/execute'
import { at, isPlanned, prepareLine, type Line, type LineMachine } from '@/engine/line'
import { advance, createRun, createSignal, type Advanced, type Run } from '@/engine/run'
import { nextPlannedTime, shiftAt } from '@/engine/shifts'
import { needsOperator } from '@/engine/stations'
import type { Challenge, ChallengeStatus } from '@/model/challenge'
import type { Command } from '@/model/commands'
import type { DeskAction } from '@/model/desk'
import type { Report, ReportPeriod, ShiftTotals } from '@/model/report'
import { mayDo, type Permission, type Role } from '@/model/roles'
import type { Action, Control, Speed } from '@/model/run'
import { judge } from '@/monitoring/challenge'
import { listDowntime, totalByReason } from '@/monitoring/downtime'
import { historySince } from '@/monitoring/history'
import { createMonitor, observe, observeMinute, work, type Monitor } from '@/monitoring/monitor'
import { listServices } from '@/monitoring/maintenance'
import { forecast, recentSpeed } from '@/monitoring/orders'
import { makeReport } from '@/monitoring/reports'
import type { Rules } from '@/monitoring/rules'
import { listShifts, shiftOee } from '@/monitoring/totals'
import type { SavedRun } from '@/storage/savedRun'
import { findTemplate, type MachineTemplate } from '@/templates'
import { findChallenge } from '@/templates/challenges'
import { rulesFor } from './rules'
import {
  longestCatchUp,
  type Ledger,
  type History,
  type Preview,
  type Result,
  type Snapshot,
} from './messages'

/** One factory being run: the engine, what monitoring has seen, and what the visitor did. */
export interface Session {
  line: Line
  rules: Rules
  run: Run
  monitor: Monitor
  actions: Action[]
  speed: Speed
  paused: boolean
  role: Role
  challenge: OwnChallenge | null
}

/** The challenge this run was started for. */
export interface OwnChallenge {
  id: string
  startedAt: number
  endsAt: number
  /** The order in its goal. */
  orderId: number | null
  /** How it went, once its shift is over. The run may go on after that. */
  result: ChallengeStatus | null
}

/** A jam needs half a simulated hour to stop the whole line: half a minute at this speed. */
const firstSpeed: Speed = 60

const keptActions = 200
const shownHistory = 24 * 3600

export function findLine(factoryId: string): Line | undefined {
  const template = findTemplate(factoryId)
  return template && prepareLine(template)
}

export function newSession(
  line: Line,
  seed: number,
  today: number,
  crew: Run['crew'] = 'manual',
): Session {
  const startTime = today + Math.min(...line.template.shifts.map(({ start }) => start)) * 60
  const rules = rulesFor(line)
  const run = createRun(line, { seed, startTime, crew, used: true, product: null })
  const monitor = createMonitor(
    rules,
    seed,
    startTime,
    run.machines.map(({ wear }) => wear),
  )
  const product = monitor.orderBook.batches[0]?.productId ?? null
  for (const own of run.machines) own.product = product
  return {
    line,
    rules,
    run,
    monitor,
    actions: [],
    speed: firstSpeed,
    paused: false,
    // So a visitor can break and repair a machine right away.
    role: 'technician',
    challenge: null,
  }
}

/** A run with a goal. Its problems come by themselves. */
export function newChallenge(line: Line, challenge: Challenge, today: number): Session {
  const session = newSession(line, challenge.seed, today)
  const { monitor, rules, run } = session
  const { goal } = challenge
  const startedAt = run.time
  const endsAt = rules.shiftAt(startedAt).end
  let orderId: number | null = null
  if (goal.kind === 'order') {
    orderId = monitor.orderBook.nextId
    const { productId, quantity } = goal
    work(
      monitor,
      rules,
      { type: 'addOrder', productId, quantity, dueAt: endsAt, urgent: true },
      startedAt,
    )
  }
  session.challenge = { id: challenge.id, startedAt, endsAt, orderId, result: null }
  return session
}

export const restoreSession = (line: Line, saved: SavedRun): Session => ({
  line,
  rules: rulesFor(line),
  run: saved.run,
  monitor: saved.monitor,
  actions: saved.actions,
  speed: saved.speed,
  paused: saved.paused,
  role: saved.role,
  challenge: saved.challenge,
})

/** Simulates some seconds, and tells what changed and what broke. */
export function step(session: Session, seconds: number): Omit<Advanced, 'run'> {
  const own = session.challenge
  const challenge = own && !own.result ? findChallenge(own.id) : undefined
  if (!own || !challenge) return simulate(session, seconds)

  const news: Omit<Advanced, 'run'> = { changes: [], breakdowns: [] }
  // The run stands still when the shift is over, so the result is exact.
  const until = Math.min(session.run.time + seconds, own.endsAt)
  while (session.run.time < until) {
    const { time } = session.run
    const moments = challenge.problems.map(({ minute }) => own.startedAt + minute * 60)
    const next = Math.min(until, ...moments.filter((moment) => moment > time))
    const { changes, breakdowns } = simulate(session, next - time)
    news.changes.push(...changes)
    news.breakdowns.push(...breakdowns)
    challenge.problems.forEach(({ machineId, faultId }, index) => {
      if (moments[index] === next) cause(session, { type: 'causeFault', machineId, faultId })
    })
  }
  if (session.run.time >= own.endsAt) {
    own.result = statusOf(session, own, challenge)
    session.paused = true
  }
  return news
}

/** A machine that already stands still cannot break again. The problem is then left out. */
function cause(session: Session, command: Command) {
  const { run, result } = execute(session.line, session.run, command)
  if (!result.ok) return
  note(session, 'simulation', command)
  session.run = run
}

function statusOf(
  { line, run, rules, monitor }: Session,
  { startedAt, endsAt, orderId }: OwnChallenge,
  challenge: Challenge,
): ChallengeStatus {
  const shifts = listShifts(monitor.totals, monitor, rules, createSignal(line, run))
  return judge(challenge, {
    endsAt,
    time: run.time,
    figures: makeReport(shifts, rules, 'shift', startedAt, run.time)?.figures,
    order: monitor.orderBook.orders.find(({ id }) => id === orderId),
  })
}

function simulate(session: Session, seconds: number): Omit<Advanced, 'run'> {
  const { line, rules, monitor } = session
  let seen = 0
  const { run, changes, breakdowns } = advance(line, session.run, seconds, {
    onMinute: (signal, soFar) => {
      observe(monitor, rules, soFar.slice(seen))
      seen = soFar.length
      return observeMinute(monitor, rules, signal)
    },
  })
  observe(monitor, rules, changes.slice(seen))
  session.run = run
  return { changes, breakdowns }
}

/**
 * Browsers may close a tab before its last save is written. The same save always goes on
 * in the same way, so replaying it up to what the page last showed loses nothing.
 */
export function catchUp(session: Session, seen: { seed: number; time: number }) {
  const missing = seen.time - session.run.time
  if (seen.seed !== session.run.seed || missing <= 0 || missing > longestCatchUp) return
  step(session, missing)
}

/** Simulates a break or a night in one go. */
export const skipIdle = (session: Session) =>
  step(session, nextPlannedTime(session.line, session.run.time) - session.run.time)

/** The demo's own controls are open to every role. */
const commandNeeds: Partial<Record<Command['type'], Permission>> = {
  start: 'operate',
  stop: 'operate',
  staff: 'operate',
  repair: 'repair',
  maintain: 'repair',
  reject: 'inspect',
}

export function act(session: Session, command: Command): Result {
  const needed = commandNeeds[command.type]
  if (needed && !mayDo(session.role, needed)) return { ok: false, reason: 'wrongRole' }
  if (session.paused) return { ok: false, reason: 'paused' }
  // The problems of a challenge are the same for everyone.
  if (!needed && session.challenge && !session.challenge.result) {
    return { ok: false, reason: 'inChallenge' }
  }
  const { run, result } = execute(session.line, session.run, command)
  if (!result.ok) return result
  note(session, needed ? session.role : 'simulation', command)
  session.run = run
  // Let it take effect now, instead of at the next tick.
  step(session, 1)
  return { ok: true }
}

const deskNeeds: Record<DeskAction['type'], Permission> = {
  acknowledge: 'acknowledge',
  explain: 'explain',
  addOrder: 'plan',
  moveOrder: 'plan',
  cancelOrder: 'plan',
  setTarget: 'plan',
}

/** Paper work goes on while the machines are paused. */
export function doDeskWork(session: Session, action: DeskAction): Result {
  if (!mayDo(session.role, deskNeeds[action.type])) return { ok: false, reason: 'wrongRole' }
  const refusal = work(session.monitor, session.rules, action, session.run.time)
  if (refusal) return { ok: false, reason: refusal }
  note(session, session.role, action)
  return { ok: true }
}

function note(session: Session, by: Action['by'], command: Action['command']) {
  session.actions = [...session.actions, { time: session.run.time, by, command }].slice(
    -keptActions,
  )
}

function controlOf(own: Run['machines'][number]): Control {
  if (own.repairLeft > 0) return 'repairing'
  if (own.brokenBy >= 0) return 'broken'
  return own.stoppedByOperator ? 'stopped' : 'free'
}

/** Stations that nobody is working on yet. */
function waitingStations(machine: LineMachine, own: Run['machines'][number]) {
  const waiting = own.out.filter(({ left }) => left === 0)
  const toStaff = waiting.filter((station) => needsOperator(machine, station)).length
  return { stationsToStaff: toStaff, stationsToRepair: waiting.length - toStaff }
}

export function takeSnapshot(
  { line, run, monitor, speed, paused, role }: Session,
  tab: Pick<Snapshot, 'readOnly' | 'canContinue' | 'saving'>,
): Snapshot {
  const { time } = run
  const later = (seconds: number) => (seconds > 0 ? time + seconds : null)
  return {
    type: 'snapshot',
    factoryId: run.templateId,
    seed: run.seed,
    time,
    speed,
    paused,
    role,
    ...tab,
    shift: shiftAt(line, time),
    resumesAt: isPlanned(line, time) ? null : nextPlannedTime(line, time),
    powerBackAt: later(run.powerOut),
    materialAt: later(run.materialDelayed),
    machines: createSignal(line, run).machines.map((signal, index) => {
      const own = at(run.machines, index)
      return {
        ...signal,
        // Pieces from an earlier shift may be taken out in this one.
        good: Math.max(0, signal.good - at(monitor.shift.good, index)),
        rejected: signal.rejected - at(monitor.shift.rejected, index),
        control: controlOf(own),
        workDoneAt: later(own.repairLeft),
        ...waitingStations(at(line.machines, index), own),
      }
    }),
    buffers: run.buffers,
  }
}

export function takeHistory({ run, monitor, actions }: Session): History {
  const since = run.time - shownHistory
  return {
    type: 'history',
    ...historySince(monitor.history, since),
    actions: actions.filter(({ time }) => time >= since),
  }
}

export function takeLedger(session: Session): Ledger {
  const { line, run, rules, monitor, challenge } = session
  const definition = challenge && findChallenge(challenge.id)
  const { time } = run
  const { history, alarmBook, orderBook, reasons, shift } = monitor
  const downtime = listDowntime(history, reasons, rules, time)
  const ready = forecast(orderBook, rules, time)
  const { orders } = orderBook
  const affected = new Map(downtime.map((stop) => [stop.chainId, stop.affected]))
  return {
    type: 'ledger',
    alarms: alarmBook.alarms
      .map((alarm) => ({
        ...alarm,
        affected: (affected.get(alarm.chainId ?? '') ?? []).map(({ machineId }) => machineId),
      }))
      .reverse(),
    downtime,
    reasons: {
      shift: totalByReason(downtime.filter(({ start }) => start >= shift.start)),
      all: totalByReason(downtime),
    },
    orders: [
      ...orders.filter(({ state }) => state === 'running'),
      ...orders.filter(({ state }) => state === 'waiting'),
      ...orders
        .filter(({ closedAt }) => closedAt !== null)
        .sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0)),
    ].map((order) => {
      const readyAt = ready.get(order.id) ?? null
      const doneAt = order.closedAt ?? readyAt ?? 0
      return { ...order, readyAt, late: order.state !== 'cancelled' && doneAt > order.dueAt }
    }),
    target: orderBook.target,
    oee: shiftOee(monitor.totals, monitor, rules, createSignal(line, run)),
    services: listServices(monitor.maintenance, rules),
    works: [...monitor.maintenance.works].reverse(),
    recentSpeed: recentSpeed(orderBook, rules) * 3600,
    challenge: definition ? (challenge.result ?? statusOf(session, challenge, definition)) : null,
  }
}

/** The past belongs to the days before the run began. */
export function takeReport(
  { line, run, rules, monitor }: Session,
  past: readonly ShiftTotals[],
  period: ReportPeriod,
  at: number,
): Report | null {
  const own = listShifts(monitor.totals, monitor, rules, createSignal(line, run))
  const report = makeReport([...past, ...own], rules, period, at, run.time)
  if (!report) return null
  const { start, end } = report
  const { machines } = historySince(monitor.history, start)
  const kept = machines.every(({ segments }) => (segments[0]?.start ?? Infinity) <= start)
  const ribbon = machines.map(({ machineId, segments }) => ({
    machineId,
    segments: segments.filter((segment) => segment.start < end),
  }))
  return { ...report, ribbon: period === 'shift' && kept ? ribbon : null }
}

/** A fault that stops the whole machine at once. */
export const stopsAtOnce = (fault: MachineTemplate['faults'][number]) =>
  fault.kind === 'sudden' && fault.stops !== 'station'

/** The machine closest to the middle that can stop at once, so its stop spreads both ways. */
export function suddenNearMiddle(machines: readonly MachineTemplate[]) {
  const distance = (machine: MachineTemplate) =>
    Math.abs(machines.indexOf(machine) - Math.floor(machines.length / 2))
  return machines
    .filter(({ faults }) => faults.some(stopsAtOnce))
    .sort((a, b) => distance(a) - distance(b))[0]
}

/** A finished shift with two typical problems, for the card on the start page. */
export function makePreview(line: Line): Preview {
  const session = newSession(line, 1, 0, 'automatic')
  const { start, end } = shiftAt(line, session.run.time)
  const machines = line.template.machines
  const middle = suddenNearMiddle(machines)
  const problems = [
    { hour: 1.5, machine: middle, fault: middle?.faults.find(stopsAtOnce) },
    { hour: 5.5, machine: machines[0], fault: machines[0]?.faults[0] },
  ]
  for (const { hour, machine, fault } of problems) {
    step(session, start + hour * 3600 - session.run.time)
    if (machine && fault) {
      act(session, { type: 'causeFault', machineId: machine.id, faultId: fault.id })
    }
  }
  step(session, end - session.run.time)
  return {
    shift: { ...shiftAt(line, start) },
    machines: historySince(session.monitor.history, start).machines,
  }
}
