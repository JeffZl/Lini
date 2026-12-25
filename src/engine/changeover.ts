import { at, type Line } from './line'
import type { Run } from './run'

/** The next product on its way to a machine. */
export interface Coming {
  /** Null when there is nothing more to make. */
  product: string | null
  /** The machine starts on it once it has taken this many pieces since the run began. */
  after: number
}

/** Tells the first machine what to make next. The others follow when the material reaches them. */
export function changeProduct(line: Line, run: Run, product: string | null) {
  const known = line.template.products.some(({ id }) => id === product)
  if (product !== null && !known) throw new Error(`There is no product "${product}".`)
  const first = at(run.machines, 0)
  const last = first.coming.at(-1)
  if ((last ? last.product : first.product) === product) return
  first.coming.push({ product, after: first.taken })
}

/**
 * Switches a machine that has used up the old product. Returns whether it is being set up.
 * What is left of the old material is too little for a whole cycle, so it is thrown away.
 */
export function tickChangeover(line: Line, run: Run, index: number): boolean {
  const machine = at(line.machines, index)
  const own = at(run.machines, index)
  for (let next = own.coming[0]; next && own.setupLeft === 0; next = own.coming[0]) {
    const left = next.after - own.taken
    if (own.inside + left >= machine.takes) break

    if (index > 0) run.buffers[index - 1] = at(run.buffers, index - 1) - left
    own.taken += left
    own.scrapped += own.inside + left
    own.inside = 0
    own.progress = 0
    own.product = next.product
    own.setupLeft = next.product === null ? 0 : machine.setupSeconds
    own.coming.shift()

    const follower = run.machines[index + 1]
    follower?.coming.push({
      product: next.product,
      after: follower.taken + at(run.buffers, index),
    })
  }
  if (own.setupLeft === 0) return false
  own.setupLeft--
  return true
}
