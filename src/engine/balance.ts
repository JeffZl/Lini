import { at, type Line } from './line'
import type { Run } from './run'

export interface MaterialBalance {
  /** True when not a single piece appeared or disappeared, anywhere in the line. */
  exact: boolean
  /** All below in pieces of the raw material, so they can be added up. */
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
  /** Raw material pieces in one piece of the material before the current machine. */
  let worth = 1
  const total = {
    started: 0,
    input: 0,
    good: 0,
    rejected: 0,
    scrapped: 0,
    inMachines: 0,
    inBuffers: 0,
  }

  line.machines.forEach(({ takes, makes }, index) => {
    const own = at(run.machines, index)
    // What went in must equal what came out plus what is loaded or thrown away.
    if ((own.taken - own.inside - own.scrapped) * makes !== (own.good + own.rejected) * takes)
      exact = false
    if (index === 0) total.input = own.taken
    total.inMachines += own.inside * worth
    total.scrapped += own.scrapped * worth

    worth *= takes / makes
    total.rejected += own.rejected * worth

    const buffer = line.buffers[index]
    if (!buffer) {
      total.good = own.good * worth
      return
    }
    const level = at(run.buffers, index)
    const next = at(run.machines, index + 1)
    if (level !== buffer.normal + own.good - next.taken) exact = false
    if (level < 0 || level > buffer.capacity) exact = false
    total.started += buffer.normal * worth
    total.inBuffers += level * worth
  })

  return { exact, ...total }
}
