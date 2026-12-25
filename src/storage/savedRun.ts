import { z } from 'zod'
import type { Line } from '@/engine/line'
import type { Run } from '@/engine/run'
import { speeds, type Action, type Speed } from '@/model/run'
import { machineStates } from '@/model/state'
import type { Monitor } from '@/monitoring/history'
import { historySchemas } from '@/worker/messages'

/** Raise this when the shape below changes. Older saves then start fresh. */
export const saveVersion = 1

const whole = z.int()
const positive = z.number().min(0)
const stream = z.strictObject({ state: whole })

const runSchema = z.strictObject({
  templateId: z.string(),
  templateVersion: whole,
  seed: whole,
  time: whole,
  crew: z.enum(['automatic', 'manual']),
  powerOut: whole.min(0),
  materialDelayed: whole.min(0),
  machines: z.array(
    z.strictObject({
      state: z.enum(machineStates),
      progress: positive,
      inside: whole.min(0),
      speed: positive,
      taken: whole.min(0),
      good: whole.min(0),
      rejected: whole.min(0),
      rejectDebt: positive,
      wear: positive,
      runningFor: whole.min(0),
      values: z.array(z.number()),
      readings: z.array(z.number()),
      faults: z.array(
        z.strictObject({
          left: z.number(),
          active: z.boolean(),
          drift: z.number(),
          hurried: z.boolean(),
        }),
      ),
      brokenBy: whole.min(-1),
      stoppedByOperator: z.boolean(),
      crewWait: whole.min(0),
      repairLeft: whole.min(0),
      luck: z.strictObject({
        faults: stream,
        scatter: stream,
        rejects: stream,
        repairs: stream,
      }),
    }),
  ),
  buffers: z.array(whole.min(0)),
}) satisfies z.ZodType<Run>

const monitorSchema = z.strictObject({
  machines: historySchemas.machines,
  chains: historySchemas.chains,
  shift: z.strictObject({
    start: z.number(),
    good: z.array(z.number()),
    rejected: z.array(z.number()),
  }),
}) satisfies z.ZodType<Monitor>

export interface SavedRun {
  version: typeof saveVersion
  factoryId: string
  /** Real time in milliseconds, to put the newest first. */
  savedAt: number
  run: Run
  monitor: Monitor
  actions: Action[]
  speed: Speed
  paused: boolean
}

const savedRunSchema = z.strictObject({
  version: z.literal(saveVersion),
  factoryId: z.string(),
  savedAt: z.number(),
  run: runSchema,
  monitor: monitorSchema,
  actions: historySchemas.actions,
  speed: z.literal(speeds),
  paused: z.boolean(),
}) satisfies z.ZodType<SavedRun>

/**
 * Reads a save, or returns undefined when it is damaged, from another version,
 * or no longer fits its factory.
 */
export function readSavedRun(value: unknown, line: Line): SavedRun | undefined {
  const parsed = savedRunSchema.safeParse(value)
  if (!parsed.success) return undefined
  const { run, monitor } = parsed.data
  const { id, version } = line.template
  const count = line.machines.length
  const fits =
    run.templateId === id &&
    run.templateVersion === version &&
    run.machines.length === count &&
    run.buffers.length === line.buffers.length &&
    run.buffers.every((level, index) => level <= (line.buffers[index]?.capacity ?? 0)) &&
    run.machines.every((own, index) => {
      const machine = line.machines[index]
      return (
        own.faults.length === machine?.faults.length &&
        own.values.length === machine.readings.length &&
        own.readings.length === machine.readings.length &&
        own.brokenBy < machine.faults.length
      )
    }) &&
    monitor.machines.length === count &&
    monitor.machines.every(
      ({ machineId, segments }, index) =>
        machineId === line.machines[index]?.template.id && segments.length > 0,
    ) &&
    monitor.shift.good.length === count &&
    monitor.shift.rejected.length === count
  return fits ? parsed.data : undefined
}
