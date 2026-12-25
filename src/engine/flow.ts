import type { MachineState } from '@/model/state'
import { nameRejects, rejectShareNow } from './faults'
import { catchFlaws, passFlaws, pickUpFlaws } from './flaws'
import { at, type Line, type LineBuffer, type LineMachine } from './line'
import { next } from './random'
import type { MachineRun, Run } from './run'

/** The part of a batch that is loading, which can wait a little. The rest takes its time. */
const loadingPart = 0.4

/** Input pieces that a machine took since the run began. */
export const takenOf = (machine: LineMachine, own: MachineRun, input: number) =>
  own.drawn * at(machine.inputs, input).pieces + at(own.scrapped, input)

/**
 * Lets one machine work for one second and returns the state it was in.
 * Material only ever moves here, and only in whole pieces.
 */
export function flow(
  line: Line,
  run: Run,
  index: number,
  machine: LineMachine,
  own: MachineRun,
): MachineState {
  const { inputs, makes, holds } = machine

  const after = line.buffers[index]
  const stored = run.buffers[index] ?? 0
  const room = after ? after.capacity - stored : Infinity

  /** Whole cycles there is material for. */
  let possible = Infinity
  let factor = 1
  for (let input = 0; input < inputs.length; input++) {
    const wanted = inputs[input]
    if (!wanted) continue
    const { from, pieces } = wanted
    const change = own.coming[input]?.[0]
    let level = Number.MAX_SAFE_INTEGER
    const before = line.buffers[from]
    if (before) {
      level = run.buffers[from] ?? 0
      // Once stopped, wait for enough material instead of flickering. The last of a
      // product never reaches that amount, so then every bit is used up.
      if (own.state === 'starved' && !change && level < before.restart) return 'starved'
      factor = Math.min(factor, 0.45 + (0.5 * level) / before.normal)
    } else if (index === 0 && run.materialDelayed > 0) {
      level = 0
    }
    // Material of the next product stays in the buffer until this one is finished.
    const available = change ? Math.min(level, change.after - takenOf(machine, own, input)) : level
    possible = Math.min(possible, Math.floor(available / pieces))
  }
  if (own.state === 'blocked' && after && room < after.restart) return 'blocked'

  const reachable = own.loaded + possible
  if (reachable < 1) {
    own.progress = 0
    return 'starved'
  }

  if (after) factor = Math.min(factor, easeOff(after, stored))
  if (machine.kind === 'batch') {
    // Only loading can wait, so it waits long enough for the whole batch to keep that pace.
    factor = own.progress < loadingPart ? loadingPart / (1 / factor - (1 - loadingPart)) : 1
  }
  const working = (machine.stations - own.out.length) / machine.stations
  const step = machine.cyclesPerSecond * factor * working
  const progress = own.progress + step
  const finished = Math.floor(progress)
  if (finished > 0 && room < makes) {
    // A finished item waits in the machine until there is somewhere to put it.
    own.progress = 1
    if (holds) {
      draw(line, run, index, machine, own, 1 - own.loaded)
      own.loaded = 1
    }
    return 'blocked'
  }

  const cycles = Math.min(finished, reachable, Math.floor(room / makes))
  const loaded = holds && reachable > cycles ? 1 : 0
  draw(line, run, index, machine, own, cycles + loaded - own.loaded)
  own.loaded = loaded
  own.progress = holds && loaded === 0 ? 0 : Math.min(progress - cycles, 1)

  if (cycles > 0) produce(line, run, index, machine, own, cycles * makes)
  own.speed = step * makes * 60
  return 'running'
}

/**
 * Real lines match their speeds. Without this, a machine that is a little faster than
 * the one after it would have to stop every few minutes. Below its normal level a buffer
 * slows the machine after it, and above that level it slows the machine before it.
 */
const easeOff = ({ capacity, normal }: LineBuffer, stored: number) =>
  0.5 + (0.5 * (capacity - stored)) / (capacity - normal)

/** Takes the material for some cycles from the buffers before the machine. */
function draw(
  line: Line,
  run: Run,
  index: number,
  machine: LineMachine,
  own: MachineRun,
  cycles: number,
) {
  if (cycles === 0) return
  if (line.hidden.length > 0) pickUpFlaws(line, run, index, cycles)
  for (const { from, pieces } of machine.inputs) {
    if (from >= 0) run.buffers[from] = (run.buffers[from] ?? 0) - cycles * pieces
  }
  own.drawn += cycles
  if (own.drawn < 0) throw new Error('A machine cannot give material back.')
}

function produce(
  line: Line,
  run: Run,
  index: number,
  machine: LineMachine,
  own: MachineRun,
  made: number,
) {
  const hides = line.hidden.length > 0
  const caught = hides ? catchFlaws(line, run, index) : undefined
  let expected = made * rejectShareNow(machine, own) * 2 * next(own.luck.rejects)
  if (caught) for (const pieces of caught) expected += pieces
  // Rejects average out to the expected share, but come irregularly.
  own.rejectDebt += expected
  const rejected = Math.min(made, Math.floor(own.rejectDebt))
  own.rejectDebt -= rejected
  own.rejected += rejected
  if (rejected > 0) nameRejects(machine, own, rejected, made, caught)
  own.good += made - rejected
  if (hides) passFlaws(line, run, index, made)
  if (index < run.buffers.length) run.buffers[index] = (run.buffers[index] ?? 0) + made - rejected
}
