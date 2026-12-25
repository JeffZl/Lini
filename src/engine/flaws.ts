import { extraRejects } from './faults'
import { at, type Line } from './line'
import type { Run } from './run'

/**
 * Some mistakes are only found further down the line, by an inspection machine. Until
 * then nobody knows, so they travel along with good pieces. They are counted as the
 * number of flawed pieces to expect, which need not be whole.
 */

/** Moves the flaws in the material that a machine takes into the machine. */
export function pickUpFlaws(line: Line, run: Run, index: number, cycles: number) {
  const own = at(run.machines, index)
  const { inputs, makes } = at(line.machines, index)
  for (const { from, pieces } of inputs) {
    if (from < 0) continue
    const flaws = at(run.flaws, from)
    const share = Math.min(1, (cycles * pieces) / at(run.buffers, from))
    for (let kind = 0; kind < flaws.length; kind++) {
      const moving = at(flaws, kind) * share
      flaws[kind] = at(flaws, kind) - moving
      own.flaws[kind] = at(own.flaws, kind) + (moving * makes) / pieces
    }
  }
}

/** The flaws this machine finds in what it just finished, by its own list of defects. */
export function catchFlaws(line: Line, run: Run, index: number): number[] | undefined {
  let caught: number[] | undefined
  const own = at(run.machines, index)
  line.hidden.forEach(({ machine, defect }, kind) => {
    if (machine !== index) return
    caught ??= own.defects.map(() => 0)
    caught[defect] = at(caught, defect) + at(own.flaws, kind)
    own.flaws[kind] = 0
  })
  return caught
}

/** Sends the remaining flaws on, with those that a developing problem just added. */
export function passFlaws(line: Line, run: Run, index: number, made: number) {
  const machine = at(line.machines, index)
  const own = at(run.machines, index)
  const after = run.flaws[index]
  for (let kind = 0; kind < line.hidden.length; kind++) {
    if (after) after[kind] = at(after, kind) + at(own.flaws, kind)
    own.flaws[kind] = 0
  }
  if (!after) return
  machine.faults.forEach((fault, faultIndex) => {
    if (fault.kind !== 'drift' || fault.hiddenIndex < 0) return
    after[fault.hiddenIndex] =
      at(after, fault.hiddenIndex) + made * extraRejects(machine, own, faultIndex)
  })
}
