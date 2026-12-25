/** Everything a person can do to a running line. */
export type Command =
  /** An operator stops or restarts a machine. */
  | { type: 'stop'; machineId: string }
  | { type: 'start'; machineId: string }
  /** A technician repairs a stopped machine, or takes a drifting one out for repair. */
  | { type: 'repair'; machineId: string }
  /** Finds someone for the stations where an operator is missing. */
  | { type: 'staff'; machineId: string }
  /** Preventive work. */
  | { type: 'maintain'; machineId: string }
  /** Bad pieces found by hand are taken out of the buffer after the machine. */
  | { type: 'reject'; machineId: string; defectId: string; pieces: number }
  /** The simulator causes trouble. These belong to the demo, not to the factory. */
  | { type: 'causeFault'; machineId: string; faultId: string }
  | { type: 'cutPower'; seconds: number }
  | { type: 'delayMaterial'; seconds: number }

export type Refusal =
  | 'unknownMachine'
  | 'unknownFault'
  | 'unknownDefect'
  | 'invalidPieces'
  | 'notEnoughPieces'
  | 'invalidDuration'
  | 'alreadyStopped'
  | 'notStopped'
  | 'needsRepair'
  | 'nothingToRepair'
  | 'repairInProgress'
  | 'nobodyMissing'
  | 'alreadyFaulty'
  | 'powerAlreadyOut'
  | 'materialAlreadyDelayed'

export type CommandResult = { ok: true } | { ok: false; reason: Refusal }
