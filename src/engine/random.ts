/**
 * Repeatable random numbers (mulberry32). A stream's whole memory is one
 * number, so it can be saved with the run and continue exactly where it was.
 */
export interface Stream {
  state: number
}

/** A number from 0 up to, but not including, 1. */
export function next(stream: Stream): number {
  stream.state = (stream.state + 0x6d2b79f5) | 0
  let mixed = stream.state
  mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
}

/**
 * Every machine gets its own streams, so a command to one machine never
 * changes the luck of another.
 */
export function createStream(seed: number, label: string): Stream {
  let hash = 2166136261 ^ seed
  for (let index = 0; index < label.length; index++) {
    hash = Math.imul(hash ^ label.charCodeAt(index), 16777619)
  }
  return { state: hash | 0 }
}

export const between = (stream: Stream, [low, high]: readonly [number, number]) =>
  low + (high - low) * next(stream)

/** A waiting time that averages to the given one, as breakdowns do. */
export const waitingTime = (stream: Stream, average: number) =>
  -Math.log(1 - next(stream)) * average
