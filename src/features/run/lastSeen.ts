import { z } from 'zod'

/**
 * The moment each run was last on screen. Writing this is instant, while the worker's
 * final save can be cut off when a tab closes.
 */
const seenSchema = z.object({ seed: z.int(), time: z.int() })
type Seen = z.infer<typeof seenSchema>

const key = (factoryId: string) => `lini.seen.${factoryId}`

export function rememberSeen({ factoryId, seed, time }: Seen & { factoryId: string }) {
  try {
    localStorage.setItem(key(factoryId), JSON.stringify({ seed, time }))
  } catch {
    // Then the run continues from its last save.
  }
}

export function forgetSeen(factoryId: string) {
  try {
    localStorage.removeItem(key(factoryId))
  } catch {
    // Nothing was stored either.
  }
}

export function readSeen(factoryId: string): Seen | undefined {
  try {
    return seenSchema.parse(JSON.parse(localStorage.getItem(key(factoryId)) ?? ''))
  } catch {
    return undefined
  }
}
