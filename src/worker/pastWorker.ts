import { z } from 'zod'
import { blueprintSchema } from '@/templates/custom'
import { shiftTotalsSchema } from './reportSchemas'
import { simulatePast } from './past'
import { lineOf } from './customFactories'

/** Makes one part of the past data, away from the factory that is running. */

export const pastJobSchema = z.strictObject({
  /** One of the six by its id, or a drawing from the builder. */
  factory: z.union([z.string(), blueprintSchema]),
  part: z.strictObject({ start: z.int(), end: z.int(), seed: z.int() }),
})
export type PastJob = z.infer<typeof pastJobSchema>

export const pastNewsSchema = z.union([
  z.strictObject({ share: z.number() }),
  z.strictObject({ shifts: z.array(shiftTotalsSchema) }),
])
export type PastNews = z.infer<typeof pastNewsSchema>

const tell = (news: PastNews) => {
  self.postMessage(news)
}

self.addEventListener('message', (event: MessageEvent<unknown>) => {
  const { factory, part } = pastJobSchema.parse(event.data)
  const line = lineOf(factory)
  if (!line) throw new Error('unknown factory')
  const days = simulatePast(line, part)
  for (let done = days.next(); ; done = days.next()) {
    if (done.done) {
      tell({ shifts: done.value })
      return
    }
    tell({ share: done.value })
  }
})
