import type { MachineState } from './state'

/** What monitoring keeps besides the state history. All times are simulated seconds. */

export type AlarmLevel = 'warning' | 'critical'

/** One thing that is wrong with a machine. */
export type Symptom =
  /** A reading past its warning limit. The value is the worst one seen. */
  | { kind: 'reading'; readingId: string; value: number; limit: number }
  /** The largest share seen. */
  | { kind: 'rejects'; share: number }
  | { kind: 'stopped'; state: MachineState }

/**
 * One problem on one machine. Everything that goes wrong with the machine while
 * the alarm is open is added to it, so a problem never raises a second one.
 */
export interface Alarm {
  id: string
  /** Null when the whole line stopped at once. */
  machineId: string | null
  level: AlarmLevel
  state: 'active' | 'acknowledged' | 'resolved'
  symptoms: Symptom[]
  openedAt: number
  acknowledgedAt: number | null
  resolvedAt: number | null
  /** The stop it led to, which tells which machines are affected. */
  chainId: string | null
}

/** A stop at its cause, with everything it led to. */
export interface Downtime {
  chainId: string
  /** Null when the whole line stopped at once. */
  machineId: string | null
  /** The state it began with. */
  state: MachineState
  start: number
  end: number | null
  /** How long the machine itself was stopped, without breaks. */
  seconds: number
  /** Null until someone chooses one. */
  reasonId: string | null
  /** A product change, which gets its reason by itself. */
  planned: boolean
  affected: { machineId: string; seconds: number }[]
  /** Finished units the bottleneck could not make because of it, and what they would earn. */
  lostUnits: number
  cost: number
}

export interface ReasonTotal {
  reasonId: string | null
  planned: boolean
  seconds: number
  cost: number
  stops: number
}

export interface Order {
  id: number
  productId: string
  /** Finished units. */
  quantity: number
  dueAt: number
  urgent: boolean
  /** Orders from the demo keep the line busy. The rest were made by a visitor. */
  by: 'demo' | 'person'
  state: 'waiting' | 'running' | 'done' | 'cancelled'
  startedAt: number | null
  /** When the full quantity was ready, or the line moved on without it. */
  closedAt: number | null
  delivered: number
}

/** Work at the desk instead of at a machine. */
export type DeskAction =
  | { type: 'acknowledge'; alarmId: string }
  | { type: 'explain'; chainId: string; reasonId: string }
  | { type: 'addOrder'; productId: string; quantity: number; dueAt: number; urgent: boolean }
  /** One place earlier or later in the queue. */
  | { type: 'moveOrder'; orderId: number; by: -1 | 1 }
  | { type: 'cancelOrder'; orderId: number }
  | { type: 'setTarget'; units: number }

export type DeskRefusal =
  | 'unknownAlarm'
  | 'alreadyAcknowledged'
  | 'unknownStop'
  | 'unknownReason'
  | 'unknownProduct'
  | 'invalidQuantity'
  | 'invalidDueTime'
  | 'queueFull'
  | 'orderNotWaiting'
  | 'cannotMove'
