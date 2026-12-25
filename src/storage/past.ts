import { z } from 'zod'
import type { Line } from '@/engine/line'
import type { ShiftTotals } from '@/model/report'
import { shiftTotalsSchema } from '@/worker/reportSchemas'

/** The eight weeks before a run, which take a while to make. */
export interface SavedPast {
  version: number
  templateVersion: number
  /** The midnight it ends at. */
  today: number
  shifts: ShiftTotals[]
}

const savedPastSchema = z.strictObject({
  version: z.int(),
  templateVersion: z.int(),
  today: z.int(),
  shifts: z.array(shiftTotalsSchema),
}) satisfies z.ZodType<SavedPast>

/** Undefined when it is damaged, or made for another day or an older factory. */
export function readSavedPast(
  value: unknown,
  line: Line,
  wanted: Pick<SavedPast, 'version' | 'today'>,
): ShiftTotals[] | undefined {
  const parsed = savedPastSchema.safeParse(value)
  if (!parsed.success) return undefined
  const { version, templateVersion, today, shifts } = parsed.data
  const fits =
    version === wanted.version &&
    today === wanted.today &&
    templateVersion === line.template.version &&
    shifts.every(({ hours }) =>
      hours.every(({ machines }) => machines.length === line.machines.length),
    )
  return fits ? shifts : undefined
}
