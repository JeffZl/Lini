import type { Command, Refusal } from './commands'

export const speeds = [1, 10, 60] as const
export type Speed = (typeof speeds)[number]

/** How a machine is held, which decides what a person can do with it. */
export type Control = 'free' | 'stopped' | 'broken' | 'repairing'

/** Something a visitor did, for the event list. */
export interface Action {
  time: number
  /** The demo's own controls are kept apart from work done in the factory. */
  by: 'simulation' | 'person'
  command: Command
}

/** Why the app said no, beyond what the engine itself refuses. */
export type AppRefusal =
  Refusal | 'paused' | 'readOnly' | 'noRun' | 'unknownFactory' | 'openElsewhere'
