import type { MachineState } from './state'

/**
 * What a factory's sensors and controllers would report. This is all that
 * monitoring ever receives, so it has to work out causes by itself.
 * Lists follow the line's own order of machines and buffers.
 */
export interface LineSignal {
  /** The simulated second that just passed, counted from 1 January 1970, local time. */
  time: number
  machines: MachineSignal[]
  /** Pieces in each buffer. buffers[i] sits after machines[i]. */
  buffers: number[]
}

export interface MachineSignal {
  state: MachineState
  /** Pieces per minute right now. Zero unless running. */
  speed: number
  /** Counters since the run began, in pieces, like a real production counter. */
  good: number
  rejected: number
  /** In the template's order of readings. */
  readings: number[]
  /** What it is set to make, or null when there is nothing to make. */
  product: string | null
}

export interface StateChange {
  time: number
  machineId: string
  from: MachineState
  to: MachineState
  product: string | null
  /** Going into setup for another product, not for a repair. */
  changeover: boolean
}
