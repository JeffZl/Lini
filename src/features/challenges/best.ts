import { z } from 'zod'
import type { ChallengeStatus } from '@/model/challenge'

/** The best result of each challenge, kept in this browser. */

const key = 'lini.challenges'
const bestSchema = z.record(
  z.string(),
  z.object({ total: z.number().min(0).max(100), reached: z.boolean() }),
)
export type Best = z.infer<typeof bestSchema>

export function readBest(): Best {
  try {
    return bestSchema.parse(JSON.parse(localStorage.getItem(key) ?? '{}'))
  } catch {
    // Blocked or damaged, so begin again.
    return {}
  }
}

/** Reaching the goal counts more than points. */
export function rememberBest({ id, over, reached, points }: ChallengeStatus) {
  if (!over) return
  const all = readBest()
  const before = all[id]
  const rank = (result: Best[string]) => result.total + (result.reached ? 1000 : 0)
  const now = { total: points.total, reached }
  if (before && rank(before) >= rank(now)) return
  try {
    localStorage.setItem(key, JSON.stringify({ ...all, [id]: now }))
  } catch {
    // The result is still shown once.
  }
}
