import type { MachineState } from '@/model/state'
import { nameRejects } from './faults'
import { at, type Line, type LineBuffer } from './line'
import { next } from './random'
import type { MachineRun, Run } from './run'

/**
 * Lets one machine work for one second and returns the state it was in.
 * Material only ever moves here, and only in whole pieces.
 */
export function flow(line: Line, run: Run, index: number, rejectShare: number): MachineState {
  const machine = at(line.machines, index)
  const own = at(run.machines, index)
  const { takes, makes } = machine
  const discrete = machine.template.kind === 'discrete'

  const before = index > 0 ? at(line.buffers, index - 1) : undefined
  const after = line.buffers[index]
  const stored = after ? at(run.buffers, index) : 0
  const room = after ? after.capacity - stored : Infinity
  const level = before
    ? at(run.buffers, index - 1)
    : run.materialDelayed > 0
      ? 0
      : Number.MAX_SAFE_INTEGER
  // Material of the next product stays in the buffer until this one is finished.
  const change = own.coming[0]
  const available = change ? Math.min(level, change.after - own.taken) : level

  // Once stopped, wait for enough material or room instead of flickering.
  // The last of a product never reaches that amount, so then every bit is used up.
  if (own.state === 'starved' && before && !change && level < before.restart) return 'starved'
  if (own.state === 'blocked' && after && room < after.restart) return 'blocked'

  const reachable = own.inside + available
  if (reachable < takes) {
    own.progress = 0
    return 'starved'
  }

  const factor = pace(before, level, after, stored)
  const progress = own.progress + machine.cyclesPerSecond * factor
  const finished = Math.floor(progress)
  if (finished > 0 && room < makes) {
    // A finished item waits in the machine until there is somewhere to put it.
    own.progress = 1
    if (discrete) draw(run, own, index, takes - own.inside)
    return 'blocked'
  }

  const cycles = Math.min(finished, Math.floor(reachable / takes), Math.floor(room / makes))
  const left = reachable - cycles * takes
  const inside = discrete && left >= takes ? takes : 0
  draw(run, own, index, cycles * takes + inside - own.inside)
  own.inside = inside
  own.progress = discrete && inside === 0 ? 0 : Math.min(progress - cycles, 1)

  const made = cycles * makes
  const rejected = countRejects(own, made, rejectShare)
  own.rejected += rejected
  if (rejected > 0) nameRejects(machine, own, rejected)
  own.good += made - rejected
  if (after) run.buffers[index] = stored + made - rejected
  own.speed = machine.cyclesPerSecond * factor * makes * 60
  return 'running'
}

/**
 * Real lines match their speeds. Without this, a machine that is a little
 * faster than the one before it would run out for a moment every few minutes.
 * Below its normal level a buffer slows the machine after it, and above that
 * level it slows the machine before it.
 */
function pace(
  before: LineBuffer | undefined,
  level: number,
  after: LineBuffer | undefined,
  stored: number,
): number {
  let factor = 1
  if (before) factor = Math.min(factor, 0.45 + (0.5 * level) / before.normal)
  if (after) {
    const roomShare = (after.capacity - stored) / (after.capacity - after.normal)
    factor = Math.min(factor, 0.5 + 0.5 * roomShare)
  }
  return factor
}

/** Moves pieces from the buffer before the machine, or the raw material store, into it. */
function draw(run: Run, own: MachineRun, index: number, pieces: number) {
  own.taken += pieces
  own.inside += pieces
  if (index > 0) run.buffers[index - 1] = at(run.buffers, index - 1) - pieces
}

/** Rejects average out to the given share, but come irregularly. */
function countRejects(own: MachineRun, made: number, rejectShare: number): number {
  if (made === 0) return 0
  own.rejectDebt += made * rejectShare * 2 * next(own.luck.rejects)
  const rejected = Math.min(made, Math.floor(own.rejectDebt))
  own.rejectDebt -= rejected
  return rejected
}
