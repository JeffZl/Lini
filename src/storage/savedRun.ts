import { z } from 'zod'
import type { Line } from '@/engine/line'
import type { Run } from '@/engine/run'
import { speeds, type Action, type Speed } from '@/model/run'
import { workKinds } from '@/model/signals'
import { machineStates } from '@/model/state'
import type { Role } from '@/model/roles'
import type { Monitor } from '@/monitoring/monitor'
import { alarmSchema, orderSchema, workSchema } from '@/worker/deskSchemas'
import { historySchemas, roleSchema } from '@/worker/messages'
import { challengeStatusSchema, hourTotalsSchema, shiftTotalsSchema } from '@/worker/reportSchemas'

/** Raise this when the shape below changes. Older saves then start fresh. */
export const saveVersion = 6

const whole = z.int()
const positive = z.number().min(0)
const stream = z.strictObject({ state: whole })
const product = z.string().nullable()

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
      loaded: whole.min(0).max(1),
      speed: positive,
      drawn: whole.min(0),
      good: whole.min(0),
      rejected: whole.min(0),
      scrapped: z.array(whole.min(0)),
      flaws: z.array(positive),
      rejectDebt: positive,
      defects: z.array(whole.min(0)),
      defectDebt: z.array(z.number()),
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
      work: z.enum(workKinds).nullable(),
      product,
      coming: z.array(z.array(z.strictObject({ product, after: whole.min(0) }))),
      out: z.array(z.strictObject({ fault: whole.min(0), wait: whole.min(0), left: whole.min(0) })),
      setupLeft: whole.min(0),
      luck: z.strictObject({
        faults: stream,
        scatter: stream,
        rejects: stream,
        repairs: stream,
      }),
    }),
  ),
  buffers: z.array(whole.min(0)),
  flaws: z.array(z.array(positive)),
}) satisfies z.ZodType<Run>

const monitorSchema = z.strictObject({
  history: z.strictObject({ machines: historySchemas.machines, chains: historySchemas.chains }),
  alarmBook: z.strictObject({
    alarms: z.array(alarmSchema),
    watches: z.array(
      z.strictObject({
        runningMinutes: whole.min(0),
        hot: z.array(whole.min(0)),
        counters: z.array(z.tuple([z.number(), z.number()])),
        stationMinutes: whole.min(0),
        calmMinutes: whole.min(0),
      }),
    ),
  }),
  reasons: z.record(z.string(), z.string()),
  orderBook: z.strictObject({
    orders: z.array(orderSchema),
    batches: z.array(
      z.strictObject({
        productId: product,
        orderIds: z.array(whole),
        from: z.array(z.number().nullable()),
      }),
    ),
    nextId: whole.min(1),
    counted: z.number(),
    recent: z.array(z.number()),
    target: positive,
    shiftStart: z.number(),
  }),
  totals: z.strictObject({
    since: z.number(),
    shifts: z.array(shiftTotalsSchema),
    hours: z.array(hourTotalsSchema),
    hour: z.strictObject({
      start: z.number(),
      good: z.array(z.number()),
      rejected: z.array(z.number()),
      defects: z.array(z.array(z.number())),
    }),
    targets: z.array(z.strictObject({ start: z.number(), target: positive })),
  }),
  maintenance: z.strictObject({ ranFor: z.array(positive), works: z.array(workSchema) }),
  shift: z.strictObject({
    start: z.number(),
    good: z.array(z.number()),
    rejected: z.array(z.number()),
  }),
}) satisfies z.ZodType<Monitor>

const challengeSchema = z.strictObject({
  id: z.string(),
  startedAt: whole,
  endsAt: whole,
  orderId: whole.nullable(),
  result: challengeStatusSchema.nullable(),
})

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
  role: Role
  challenge: z.infer<typeof challengeSchema> | null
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
  role: roleSchema,
  challenge: challengeSchema.nullable(),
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
  const { history, alarmBook, orderBook, totals, maintenance } = monitor
  const products = new Set<string | null>([null, ...line.template.products.map((item) => item.id)])
  const fits =
    run.templateId === id &&
    run.templateVersion === version &&
    run.machines.length === count &&
    run.buffers.length === line.buffers.length &&
    run.buffers.every((level, index) => level <= (line.buffers[index]?.capacity ?? 0)) &&
    run.flaws.length === line.buffers.length &&
    run.flaws.every((flaws) => flaws.length === line.hidden.length) &&
    run.machines.every((own, index) => {
      const machine = line.machines[index]
      return (
        own.faults.length === machine?.faults.length &&
        own.values.length === machine.readings.length &&
        own.readings.length === machine.readings.length &&
        own.defects.length === machine.defectShares.length &&
        own.defectDebt.length === machine.defectShares.length &&
        own.brokenBy < machine.faults.length &&
        products.has(own.product) &&
        own.scrapped.length === machine.inputs.length &&
        own.coming.length === machine.inputs.length &&
        own.coming.flat().every((next) => products.has(next.product)) &&
        own.flaws.length === line.hidden.length &&
        own.out.length <= machine.stations &&
        own.out.every(({ fault }) => fault < machine.faults.length)
      )
    }) &&
    history.machines.length === count &&
    history.machines.every(
      ({ machineId, segments }, index) =>
        machineId === line.machines[index]?.template.id && segments.length > 0,
    ) &&
    alarmBook.watches.length === count + 1 &&
    orderBook.batches.length > 0 &&
    orderBook.batches.every(({ from }) => from.length === count) &&
    orderBook.orders.every((order) => products.has(order.productId)) &&
    totals.hour.good.length === count &&
    totals.hour.rejected.length === count &&
    totals.hour.defects.length === count &&
    maintenance.ranFor.length === count &&
    [...totals.hours, ...totals.shifts.flatMap(({ hours }) => hours)].every(
      ({ machines }) => machines.length === count,
    ) &&
    monitor.shift.good.length === count &&
    monitor.shift.rejected.length === count
  return fits ? parsed.data : undefined
}
