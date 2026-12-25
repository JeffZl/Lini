import { unitPieces, type BlueprintMachine } from './blueprint'
import { findType } from './catalogue'

/** What follows from a drawing: the order of the machines, their cycles, and their speeds. */

const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b))

/** One cycle in whole pieces. A batch is loaded at once, other machines work in the smallest steps. */
export function cycleOf({ type, takes, makes }: BlueprintMachine) {
  const pieces = ({ unit, amount }: typeof makes) =>
    Math.max(1, Math.round(amount * unitPieces[unit]))
  const inputs = takes.map(pieces)
  const output = pieces(makes)
  const step = findType(type)?.kind === 'batch' ? 1 : inputs.reduce(divisor, output)
  return { takes: inputs.map((input) => input / step), makes: output / step }
}

/** Every machine after those that supply it, one branch after the other. Needs one connected line. */
export function inOrder(machines: readonly BlueprintMachine[]): BlueprintMachine[] {
  const visit = (machine: BlueprintMachine): BlueprintMachine[] => [
    ...machines
      .filter(({ to }) => to?.machine === machine.id)
      .sort((a, b) => (a.to?.input ?? 0) - (b.to?.input ?? 0))
      .flatMap(visit),
    machine,
  ]
  const last = machines.find(({ to }) => to === null)
  return last ? visit(last) : []
}

/** Finished units an hour that each machine allows, and the slowest one, which sets the pace. */
export function paces(order: readonly BlueprintMachine[]) {
  /** Finished pieces for each piece a machine makes. */
  const worth = new Map<string, number>()
  const speeds = order
    .toReversed()
    .map((machine) => {
      const next = order.find(({ id }) => id === machine.to?.machine)
      const cycle = next && cycleOf(next)
      const each =
        cycle && next
          ? ((worth.get(next.id) ?? 0) * cycle.makes) / (cycle.takes[machine.to?.input ?? 0] ?? 1)
          : 1
      worth.set(machine.id, each)
      return { machine, finished: machine.perHour * unitPieces[machine.makes.unit] * each }
    })
    .reverse()
  const last = order.at(-1)
  const perUnit = last ? unitPieces[last.makes.unit] : 1
  const slowest = speeds.reduce(
    (least, speed) => (speed.finished < least.finished ? speed : least),
    speeds[0] ?? { finished: 0, machine: undefined },
  )
  return {
    bottleneck: slowest.machine,
    finished: slowest.finished / perUnit,
    speeds: speeds.map(({ machine, finished }) => ({
      id: machine.id,
      finished: finished / perUnit,
    })),
  }
}

/** The most pieces that go into or out of a buffer at once. */
function largestStep(machine: BlueprintMachine, order: readonly BlueprintMachine[]) {
  const next = order.find(({ id }) => id === machine.to?.machine)
  const taken = next ? (cycleOf(next).takes[machine.to?.input ?? 0] ?? 1) : 1
  return Math.max(cycleOf(machine).makes, taken)
}

/** Room for three steps, so that both machines can work while the other loads. */
export const suggestedBuffer = (machine: BlueprintMachine, order: readonly BlueprintMachine[]) =>
  Math.max(1, Math.ceil((3 * largestStep(machine, order)) / unitPieces[machine.makes.unit]))

/** Levels of the buffer after a machine, in its unit. */
export function bufferLevels(machine: BlueprintMachine, order: readonly BlueprintMachine[]) {
  const each = unitPieces[machine.makes.unit]
  const step = largestStep(machine, order)
  const capacity = Math.floor(machine.buffer * each)
  const restart = Math.max(step, Math.floor(capacity * 0.08))
  const normal = Math.max(restart + 1, Math.floor(capacity * 0.42))
  return { capacity: capacity / each, normal: normal / each, restart: restart / each }
}
