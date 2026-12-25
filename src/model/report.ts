import type { ReasonTotal } from './desk'
import type { MachineHistory } from './history'
import type { MachineState } from './state'

/** What is kept for reports. All times are simulated seconds. */

export interface MachineTotals {
  /** Seconds in each state. */
  states: Record<MachineState, number>
  /** Pieces. */
  good: number
  rejected: number
}

export interface HourTotals {
  start: number
  end: number
  /** In line order. */
  machines: MachineTotals[]
}

export interface ShiftTotals {
  /** A message key. */
  name: string
  start: number
  end: number
  /** Good finished units it should make. */
  target: number
  /** Hours in which nothing was planned are left out. */
  hours: HourTotals[]
  /** Stops that began in this shift. */
  reasons: ReasonTotal[]
  ordersDone: number
  ordersLate: number
}

/** Every value the calculation needs, so a page can show how it was made. */
export interface Oee {
  /** Seconds the machine should have run. */
  planned: number
  states: Record<MachineState, number>
  /** Pieces, good and rejected. */
  total: number
  good: number
  /** Seconds the total output takes at full speed. */
  idealSeconds: number
  /** Null when there is nothing to divide by. */
  availability: number | null
  performance: number | null
  quality: number | null
  value: number | null
}

export const reportPeriods = ['shift', 'day', 'week'] as const
export type ReportPeriod = (typeof reportPeriods)[number]

export interface ReportFigures {
  oee: Oee
  /** Finished units. */
  good: number
  target: number
  /** Rejects of all machines, as the finished units they would have become. */
  rejected: number
  /** Time lost at the machines that caused the stops. */
  stopped: number
  cost: number
  ordersDone: number
  ordersLate: number
}

export interface ReportBar {
  start: number
  end: number
  good: number
  /** Null for an hour, which has no target of its own. */
  target: number | null
  oee: number | null
}

export interface Report {
  period: ReportPeriod
  start: number
  end: number
  /** A message key, for a shift. */
  shiftName: string | null
  /** It has not ended yet. */
  ongoing: boolean
  /** A moment inside the period before and after it, if there is one. */
  previousAt: number | null
  nextAt: number | null
  figures: ReportFigures
  /** The period before it, to compare with. */
  before: ReportFigures | null
  /** Hours of a shift or day, or the days of a week. */
  bars: ReportBar[]
  machines: MachineTotals[]
  /** The largest first. */
  reasons: ReasonTotal[]
  /** For a shift of the visitor's own run, as long as its states are kept. */
  ribbon: MachineHistory[] | null
}
