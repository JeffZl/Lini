import { takenOf } from './flow'
import { at, type Line } from './line'
import type { Run } from './run'

export interface MaterialBalance {
  /** True when not a single piece appeared or disappeared, anywhere in the line. */
  exact: boolean
  /** All below in pieces of raw material, so they can be added up. */
  started: number
  input: number
  good: number
  rejected: number
  /** Leftovers from changing product. */
  scrapped: number
  inMachines: number
  inBuffers: number
}

/** Accounts for every piece: started with + input = good + rejected + scrapped + still inside. */
export function materialBalance(line: Line, run: Run): MaterialBalance {
  let exact = true
  /** Raw material pieces in one piece of what each machine makes. */
  const worth: number[] = []
  const total = {
    started: 0,
    input: 0,
    good: 0,
    rejected: 0,
    scrapped: 0,
    inMachines: 0,
    inBuffers: 0,
  }

  line.machines.forEach((machine, index) => {
    const { inputs, makes, to } = machine
    const own = at(run.machines, index)
    // What went in must equal what came out plus what is loaded or thrown away.
    if ((own.drawn - own.loaded) * makes !== own.good + own.rejected) exact = false
    let perCycle = 0
    inputs.forEach(({ from, pieces }, input) => {
      const each = from < 0 ? 1 : at(worth, from)
      perCycle += pieces * each
      if (from < 0) total.input += takenOf(machine, own, input)
      total.scrapped += at(own.scrapped, input) * each
    })
    total.inMachines += own.loaded * perCycle
    const each = perCycle / makes
    worth.push(each)
    total.rejected += own.rejected * each

    const buffer = line.buffers[index]
    if (!buffer) {
      total.good = own.good * each
      return
    }
    const level = at(run.buffers, index)
    const follower = at(line.machines, to)
    const input = follower.inputs.findIndex(({ from }) => from === index)
    const taken = takenOf(follower, at(run.machines, to), input)
    if (level !== buffer.normal + own.good - taken) exact = false
    if (level < 0 || level > buffer.capacity) exact = false
    total.started += buffer.normal * each
    total.inBuffers += level * each
  })

  return { exact, ...total }
}
