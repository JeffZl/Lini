import type { MachineState } from '@/model/state'

/** Times are simulated seconds since midnight. */
export interface RibbonSegment {
  id: string
  state: MachineState
  start: number
  end: number
  /** The stop chain this stop belongs to, if it caused or suffered one. */
  chainId?: string | null
}

export interface RibbonMachine {
  id: string
  name: string
  /** The row of the machine it supplies, or null at the end. The next one if left out. */
  supplies?: number | null
  segments: readonly RibbonSegment[]
}

export interface StopChain {
  id: string
  /** The segment of the machine that stopped first, or null when all stopped at once. */
  causeId: string | null
  /** Why it stopped, already translated. */
  reason: string
}

export interface ChainStop {
  row: number
  machine: RibbonMachine
  segment: RibbonSegment
}

/** Every stop in a chain, in line order. */
export function stopsInChain(machines: readonly RibbonMachine[], chainId: string): ChainStop[] {
  return machines.flatMap((machine, row) =>
    machine.segments
      .filter((segment) => segment.chainId === chainId)
      .map((segment) => ({ row, machine, segment })),
  )
}

/**
 * One stop for each machine in a chain. A machine that broke, or was set up, may also have
 * waited before or after that, which would only repeat it.
 */
export function mainStops(machines: readonly RibbonMachine[], chainId: string): ChainStop[] {
  const stops = stopsInChain(machines, chainId)
  return machines.flatMap((_, row) => {
    const own = stops.filter((stop) => stop.row === row)
    const main = own.find(({ segment }) => segment.state === 'down' || segment.state === 'setup')
    return main ?? own[0] ?? []
  })
}

/**
 * Pairs of stops to connect: from each machine to the next one down the line that also
 * stopped. Branches are followed separately, because they do not affect each other directly.
 */
export function linkedStops(
  machines: readonly RibbonMachine[],
  stops: readonly ChainStop[],
): [ChainStop, ChainStop][] {
  const next = (row: number) => {
    const { supplies } = machines[row] ?? {}
    return supplies === undefined ? row + 1 : (supplies ?? machines.length)
  }
  return stops.flatMap((from): [ChainStop, ChainStop][] => {
    for (let row = next(from.row); row < machines.length; row = next(row)) {
      const to = stops.find((stop) => stop.row === row)
      if (to) return [[from, to]]
    }
    return []
  })
}

/** The stop nearest to a tapped time, so thin segments are still easy to hit. */
export function nearestStop(
  segments: readonly RibbonSegment[],
  time: number,
  reach: number,
): RibbonSegment | undefined {
  let best: RibbonSegment | undefined
  let bestDistance = reach
  for (const segment of segments) {
    if (!segment.chainId) continue
    const distance = Math.max(segment.start - time, time - segment.end, 0)
    if (distance <= bestDistance) {
      if (distance === bestDistance && best) continue
      best = segment
      bestDistance = distance
    }
  }
  return best
}

const hour = 3600

/** Whole hours, or half hours in a short window, spaced so that their labels do not touch. */
export function timeTicks(start: number, end: number, width: number, minSpacing = 56): number[] {
  if (end <= start || width <= 0) return []
  const pixelsPerHour = (width / (end - start)) * hour
  const steps = end - start <= 3 * hour ? [0.5, 1, 2] : [1, 2, 3, 4, 6, 12]
  const step = steps.find((hours) => hours * pixelsPerHour >= minSpacing) ?? 24
  const ticks: number[] = []
  for (let time = Math.ceil(start / (step * hour)) * step * hour; time <= end; time += step * hour)
    ticks.push(time)
  return ticks
}

/** The shift as known at a moment: later segments removed, the current one cut short. */
export function upTo(machines: readonly RibbonMachine[], now: number): RibbonMachine[] {
  return machines.map((machine) => ({
    ...machine,
    segments: machine.segments
      .filter((segment) => segment.start < now)
      .map((segment) => (segment.end > now ? { ...segment, end: now } : segment)),
  }))
}

export interface Window {
  start: number
  end: number
}

/**
 * The last two hours or so, where a spreading stop is wide enough to see.
 * It moves in half-hour steps, so the picture stands still in between.
 */
export function recentWindow(shift: Window, now: number): Window {
  const length = 2 * hour
  if (shift.end - shift.start <= length) return shift
  const step = hour / 2
  const end = shift.start + Math.ceil((now - shift.start + 1) / step) * step
  const start = Math.min(Math.max(shift.start, end - length), shift.end - length)
  return { start, end: start + length }
}

/** Cuts off what happened before a moment, such as the start of the shift. */
export function between(machines: readonly RibbonMachine[], start: number): RibbonMachine[] {
  return machines.map((machine) => ({
    ...machine,
    segments: machine.segments
      .filter((segment) => segment.end > start)
      .map((segment) => (segment.start < start ? { ...segment, start } : segment)),
  }))
}
