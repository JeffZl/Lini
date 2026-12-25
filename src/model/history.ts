import type { MachineState } from './state'

/** One unbroken stretch of a machine in one state. Times are simulated seconds. */
export interface Segment {
  /** Unique within a run. */
  id: string
  state: MachineState
  start: number
  /** Null while it is still going on. */
  end: number | null
  /** The chain this stop belongs to. Null for running and idle. */
  chainId: string | null
  /** What the machine was set to make. */
  product: string | null
  /** Being set up for that product, not repaired. */
  changeover: boolean
  /** Preventive work. */
  service: boolean
}

export interface MachineHistory {
  machineId: string
  segments: Segment[]
}

/**
 * Stops with one shared cause. The cause is the segment of the machine that
 * stopped first, or null when the whole line stopped in the same second.
 */
export interface Chain {
  id: string
  causeId: string | null
}
