import type { Chain, MachineHistory, Segment } from '@/model/history'
import type { StateChange } from '@/model/signals'
import type { MachineState } from '@/model/state'

/** Every state of every machine, and what caused each stop. */
export interface StopHistory {
  /** In line order. */
  machines: MachineHistory[]
  chains: Chain[]
}

/** Buffers delay the effect of a stop, so its cause may already be over. */
const memory = 45 * 60

const keepFor = 7 * 24 * 3600

export const createHistory = (
  machineIds: readonly string[],
  time: number,
  product: string | null,
): StopHistory => ({
  machines: machineIds.map((machineId) => ({
    machineId,
    segments: [
      {
        id: `${machineId}-${time}`,
        state: 'idle',
        start: time,
        end: null,
        chainId: null,
        product,
        changeover: false,
        service: false,
      },
    ],
  })),
  chains: [],
})

/** Adds state changes, in time order, and works out what caused each stop. */
export function observeChanges(history: StopHistory, changes: readonly StateChange[]) {
  let index = 0
  while (index < changes.length) {
    const time = changes[index]?.time ?? 0
    const sameSecond: StateChange[] = []
    for (let change = changes[index]; change?.time === time; change = changes[++index]) {
      sameSecond.push(change)
    }
    observeSecond(history, time, sameSecond)
  }
  forget(history, changes.at(-1)?.time ?? 0)
}

const isStop = (state: MachineState) => state !== 'running' && state !== 'idle'

function observeSecond(history: StopHistory, time: number, changes: StateChange[]) {
  const opened: { row: number; segment: Segment; earlier: Segment | undefined }[] = []
  for (const { machineId, to, product, changeover, service } of changes) {
    const row = history.machines.findIndex((machine) => machine.machineId === machineId)
    const segments = history.machines[row]?.segments
    if (!segments) continue
    const last = segments.at(-1)
    // A break in between does not make it a new problem.
    const earlier = last?.state === 'idle' ? segments.at(-2) : undefined
    // Neither does repairing what broke.
    const repairs = last?.state === 'down' && to === 'setup' && !changeover && !service
    if (last) last.end = time
    if (last && last.start === time) segments.pop()
    const segment: Segment = {
      id: `${machineId}-${time}`,
      state: to,
      start: time,
      end: null,
      chainId: repairs ? last.chainId : null,
      product,
      changeover,
      service,
    }
    segments.push(segment)
    if (isStop(to)) opened.push({ row, segment, earlier })
  }

  for (const { segment, earlier } of opened) {
    if (earlier?.state === segment.state) segment.chainId ??= earlier.chainId
  }

  // Machines do not break in the very same second by chance.
  const together = opened.filter(({ segment }) => segment.state === 'down' && !segment.chainId)
  if (together.length > 1) {
    const chain: Chain = { id: `line-${time}`, causeId: null }
    history.chains.push(chain)
    for (const { segment } of together) segment.chainId = chain.id
  }

  // A product change moves down the line, so each machine follows the one before it.
  for (const { row, segment } of opened) {
    if (!segment.chainId && segment.changeover) {
      const lead = history.machines[row - 1]?.segments.findLast(({ changeover }) => changeover)
      if (lead?.product === segment.product) segment.chainId = lead.chainId
    }
  }

  // Machines that stopped by themselves first, so the others can point at them.
  for (const { segment } of opened) {
    if (!segment.chainId && (segment.state === 'down' || segment.state === 'setup')) {
      startChain(history, segment)
    }
  }
  const waiting = opened.filter(({ segment }) => !segment.chainId)
  // Nearest to the cause first: starved down the line, blocked up the line.
  waiting.sort((a, b) => (a.segment.state === 'starved' ? a.row - b.row : b.row - a.row))
  for (const { row, segment } of waiting) {
    segment.chainId = findCause(history, row, segment, time)?.chainId ?? null
    if (!segment.chainId) startChain(history, segment)
  }
}

function startChain(history: StopHistory, segment: Segment) {
  segment.chainId = segment.id
  history.chains.push({ id: segment.id, causeId: segment.id })
}

/**
 * A starved machine looks up the line and a blocked one looks down it, to the
 * nearest machine that is stopped or was until recently.
 */
function findCause(
  history: StopHistory,
  row: number,
  segment: Segment,
  time: number,
): Segment | undefined {
  const step = segment.state === 'starved' ? -1 : 1
  for (let next = row + step; history.machines[next]; next += step) {
    const segments = history.machines[next]?.segments ?? []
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

function forget(history: StopHistory, time: number) {
  const oldest = time - keepFor
  const isOld = ({ segments }: MachineHistory) => (segments[0]?.end ?? Infinity) < oldest
  if (!history.machines.some(isOld)) return
  for (const machine of history.machines) {
    const first = machine.segments.findIndex(({ end }) => end === null || end >= oldest)
    if (first > 0) machine.segments.splice(0, first)
  }
  const used = new Set(
    history.machines.flatMap(({ segments }) => segments.map(({ chainId }) => chainId)),
  )
  if (history.chains.some(({ id }) => !used.has(id))) {
    history.chains = history.chains.filter(({ id }) => used.has(id))
  }
}

/** The history since a moment, for showing. */
export function historySince(history: StopHistory, since: number): StopHistory {
  const machines = history.machines.map(({ machineId, segments }) => ({
    machineId,
    segments: segments.filter(({ end }) => end === null || end > since),
  }))
  const shown = new Set(machines.flatMap(({ segments }) => segments.map(({ chainId }) => chainId)))
  return { machines, chains: history.chains.filter(({ id }) => shown.has(id)) }
}
