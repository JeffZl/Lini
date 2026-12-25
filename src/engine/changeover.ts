import { takenOf } from './flow'
import { at, type Line, type LineMachine } from './line'
import type { MachineRun, Run } from './run'

/** The next product on its way to a machine, for each of its inputs. */
export interface Coming {
  /** Null when there is nothing more to make. */
  product: string | null
  /** The machine starts on it once it has taken this many pieces since the run began. */
  after: number
}

/** What a machine at the start of the line should make from now on. */
export interface NextProduct {
  /** Its place in the line. */
  row: number
  product: string | null
}

/** Tells a first machine what to make next. The others follow when the material reaches them. */
export function changeProduct(line: Line, run: Run, { row, product }: NextProduct) {
  const known = line.template.products.some(({ id }) => id === product)
  if (product !== null && !known) throw new Error(`There is no product "${product}".`)
  if (!line.sources.includes(row)) throw new Error(`Machine ${row} is not at the start.`)
  const machine = at(line.machines, row)
  const own = at(run.machines, row)
  const input = at(machine.gates, 0)
  const coming = at(own.coming, input)
  const last = coming.at(-1)
  if ((last ? last.product : own.product) === product) return
  coming.push({ product, after: takenOf(machine, own, input) })
}

/**
 * Switches a machine that has used up the old product. Returns whether it is being set up.
 * What is left of the old material is too little for a whole cycle, so it is thrown away.
 */
export function tickChangeover(
  line: Line,
  run: Run,
  index: number,
  machine: LineMachine,
  own: MachineRun,
): boolean {
  const { gates, inputs } = machine
  // Almost always there is nothing to do, and this runs every second.
  if (own.setupLeft === 0 && !anyComing(own, gates)) return false
  while (own.setupLeft === 0 && anyComing(own, gates)) {
    if (own.loaded > 0) break
    /** Pieces of the old product that are still to come, as far as is known. */
    const left = gates.map((input) => {
      const change = at(own.coming, input)[0]
      return change ? change.after - takenOf(machine, own, input) : Infinity
    })
    if (gates.every((input, gate) => at(left, gate) >= at(inputs, input).pieces)) break
    // Where branches meet, the new product has to come in from all of them. Parts of the
    // old one that no longer have a counterpart would block their branch, so they go.
    if (left.includes(Infinity)) {
      gates.forEach((input, gate) => {
        const { from } = at(inputs, input)
        if (at(left, gate) === Infinity) discard(run, own, input, from, at(run.buffers, from))
      })
      break
    }

    const { product } = at(at(own.coming, at(gates, 0)), 0)
    gates.forEach((input, gate) => {
      discard(run, own, input, at(inputs, input).from, at(left, gate))
      at(own.coming, input).shift()
    })
    own.progress = 0
    own.product = product
    own.setupLeft = product === null ? 0 : machine.setupSeconds

    const follower = line.machines[machine.to]
    if (!follower) continue
    const input = follower.inputs.findIndex(({ from }) => from === index)
    const next = at(run.machines, machine.to)
    at(next.coming, input).push({
      product,
      after: takenOf(follower, next, input) + at(run.buffers, index),
    })
  }
  if (own.setupLeft === 0) return false
  own.setupLeft--
  return true
}

const anyComing = (own: MachineRun, gates: readonly number[]) => {
  for (const input of gates) if (own.coming[input]?.length) return true
  return false
}

/** Throws away material that waits before a machine. */
function discard(run: Run, own: MachineRun, input: number, from: number, pieces: number) {
  if (pieces === 0) return
  own.scrapped[input] = at(own.scrapped, input) + pieces
  if (from < 0) return
  const level = at(run.buffers, from)
  run.buffers[from] = level - pieces
  run.flaws[from] = at(run.flaws, from).map((flaws) => (flaws * (level - pieces)) / level)
}
