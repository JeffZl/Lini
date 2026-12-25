import { z } from 'zod'
import { shiftTotalsSchema } from './reportSchemas'
import { simulatePast } from './past'
import { findLine } from './session'

/** Makes one part of the past data, away from the factory that is running. */

export const pastJobSchema = z.strictObject({
  factoryId: z.string(),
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
  const { factoryId, part } = pastJobSchema.parse(event.data)
  const line = findLine(factoryId)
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
