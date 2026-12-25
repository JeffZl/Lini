import type { Command, Refusal } from './commands'
import type { DeskAction, DeskRefusal } from './desk'
import type { Role } from './roles'

export const speeds = [1, 10, 60] as const
export type Speed = (typeof speeds)[number]

/** How a machine is held, which decides what a person can do with it. */
export type Control = 'free' | 'stopped' | 'broken' | 'repairing'

/** Something a visitor did, for the event list. */
export interface Action {
  time: number
  /** The demo's own controls are kept apart from work done in the factory. */
  by: 'simulation' | Role
  command: Command | DeskAction
}

/** Why the app said no, beyond what the engine itself refuses. */
export type AppRefusal =
  | Refusal
  | DeskRefusal
  | 'wrongRole'
  | 'paused'
  | 'inChallenge'
  | 'unknownChallenge'
  | 'readOnly'
  | 'noRun'
  | 'unknownFactory'
  | 'openElsewhere'
  | 'unfinishedFactory'
  | 'tooManyFactories'
  | 'notStored'
