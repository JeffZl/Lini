import type { MachineState } from '@/model/state'

/** Times are simulated seconds since midnight. */
export interface RibbonSegment {
  id: string
  state: MachineState
  start: number
  end: number
  /** The stop chain this stop belongs to, if it caused or suffered one. */
  chainId?: string
}

export interface RibbonMachine {
  id: string
  name: string
  segments: readonly RibbonSegment[]
}

export interface StopChain {
  id: string
  /** The segment of the machine that stopped first. */
  causeId: string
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

/** Whole hours, spaced so that their labels do not touch. */
export function hourTicks(start: number, end: number, width: number, minSpacing = 56): number[] {
  if (end <= start || width <= 0) return []
  const pixelsPerHour = (width / (end - start)) * hour
  const step = [1, 2, 3, 4, 6, 12, 24].find((hours) => hours * pixelsPerHour >= minSpacing) ?? 24
  const ticks: number[] = []
  for (let time = Math.ceil(start / hour) * hour; time <= end; time += step * hour) ticks.push(time)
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
