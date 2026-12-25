import type { Chain, MachineHistory, Segment } from '@/model/history'
import type { LineSignal, StateChange } from '@/model/signals'
import type { MachineState } from '@/model/state'

/** What monitoring remembers. Plain data, saved with the run. */
export interface Monitor {
  /** In line order. */
  machines: MachineHistory[]
  chains: Chain[]
  /** Counters at the start of the current shift, so its output can be told apart. */
  shift: { start: number; good: number[]; rejected: number[] }
}

/** Buffers delay the effect of a stop, so its cause may already be over. */
const memory = 45 * 60

const keepFor = 7 * 24 * 3600

export function createMonitor(
  machineIds: readonly string[],
  time: number,
  shiftStart: number,
): Monitor {
  return {
    machines: machineIds.map((machineId) => ({
      machineId,
      segments: [
        { id: `${machineId}-${time}`, state: 'idle', start: time, end: null, chainId: null },
      ],
    })),
    chains: [],
    shift: {
      start: shiftStart,
      good: machineIds.map(() => 0),
      rejected: machineIds.map(() => 0),
    },
  }
}

/** Notes the counters when a new shift begins. Call for every simulated second. */
export function observeShift(monitor: Monitor, shiftStart: number, before: LineSignal | undefined) {
  if (shiftStart === monitor.shift.start) return
  monitor.shift = {
    start: shiftStart,
    good: monitor.machines.map((_, index) => before?.machines[index]?.good ?? 0),
    rejected: monitor.machines.map((_, index) => before?.machines[index]?.rejected ?? 0),
  }
}

/** Adds state changes, in time order, and works out what caused each stop. */
export function observeChanges(monitor: Monitor, changes: readonly StateChange[]) {
  let index = 0
  while (index < changes.length) {
    const time = changes[index]?.time ?? 0
    const sameSecond: StateChange[] = []
    for (let change = changes[index]; change?.time === time; change = changes[++index]) {
      sameSecond.push(change)
    }
    observeSecond(monitor, time, sameSecond)
  }
  forget(monitor, changes.at(-1)?.time ?? 0)
}

const isStop = (state: MachineState) => state !== 'running' && state !== 'idle'

function observeSecond(monitor: Monitor, time: number, changes: StateChange[]) {
  const opened: { row: number; segment: Segment; earlier: Segment | undefined }[] = []
  for (const { machineId, to } of changes) {
    const row = monitor.machines.findIndex((machine) => machine.machineId === machineId)
    const segments = monitor.machines[row]?.segments
    if (!segments) continue
    const last = segments.at(-1)
    // A break in between does not make it a new problem.
    const earlier = last?.state === 'idle' ? segments.at(-2) : undefined
    if (last) last.end = time
    if (last && last.start === time) segments.pop()
    const segment: Segment = {
      id: `${machineId}-${time}`,
      state: to,
      start: time,
      end: null,
      chainId: null,
    }
    segments.push(segment)
    if (isStop(to)) opened.push({ row, segment, earlier })
  }

  for (const { segment, earlier } of opened) {
    if (earlier?.state === segment.state) segment.chainId = earlier.chainId
  }

  // Machines do not break in the very same second by chance.
  const together = opened.filter(({ segment }) => segment.state === 'down' && !segment.chainId)
  if (together.length > 1) {
    const chain: Chain = { id: `line-${time}`, causeId: null }
    monitor.chains.push(chain)
    for (const { segment } of together) segment.chainId = chain.id
  }

  // Machines that stopped by themselves first, so the others can point at them.
  for (const { segment } of opened) {
    if (!segment.chainId && (segment.state === 'down' || segment.state === 'setup')) {
      startChain(monitor, segment)
    }
  }
  const waiting = opened.filter(({ segment }) => !segment.chainId)
  // Nearest to the cause first: starved down the line, blocked up the line.
  waiting.sort((a, b) => (a.segment.state === 'starved' ? a.row - b.row : b.row - a.row))
  for (const { row, segment } of waiting) {
    segment.chainId = findCause(monitor, row, segment, time)?.chainId ?? null
    if (!segment.chainId) startChain(monitor, segment)
  }
}

function startChain(monitor: Monitor, segment: Segment) {
  segment.chainId = segment.id
  monitor.chains.push({ id: segment.id, causeId: segment.id })
}

/**
 * A starved machine looks up the line and a blocked one looks down it, to the
 * nearest machine that is stopped or was until recently.
 */
function findCause(
  monitor: Monitor,
  row: number,
  segment: Segment,
  time: number,
): Segment | undefined {
  const step = segment.state === 'starved' ? -1 : 1
  for (let next = row + step; monitor.machines[next]; next += step) {
    const segments = monitor.machines[next]?.segments ?? []
    for (let index = segments.length - 1; index >= 0; index--) {
      const candidate = segments[index]
      if (!candidate || (candidate.end !== null && candidate.end < time - memory)) break
      const passesOn =
        candidate.state === 'down' ||
        candidate.state === 'setup' ||
        candidate.state === segment.state
      if (passesOn && candidate.chainId) return candidate
    }
  }
  return undefined
}

function forget(monitor: Monitor, time: number) {
  const oldest = time - keepFor
  for (const machine of monitor.machines) {
    const first = machine.segments.findIndex(({ end }) => end === null || end >= oldest)
    if (first > 0) machine.segments.splice(0, first)
  }
  const used = new Set(
    monitor.machines.flatMap(({ segments }) => segments.map(({ chainId }) => chainId)),
  )
  if (monitor.chains.some(({ id }) => !used.has(id))) {
    monitor.chains = monitor.chains.filter(({ id }) => used.has(id))
  }
}

/** The history since a moment, for showing. */
export function historySince(
  monitor: Monitor,
  since: number,
): Pick<Monitor, 'machines' | 'chains'> {
  const machines = monitor.machines.map(({ machineId, segments }) => ({
    machineId,
    segments: segments.filter(({ end }) => end === null || end > since),
  }))
  const shown = new Set(machines.flatMap(({ segments }) => segments.map(({ chainId }) => chainId)))
  return { machines, chains: monitor.chains.filter(({ id }) => shown.has(id)) }
}
