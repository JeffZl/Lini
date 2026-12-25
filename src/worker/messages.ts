import { z } from 'zod'
import { blueprintSchema } from '@/templates/custom'
import type { Command } from '@/model/commands'
import type { Chain, MachineHistory } from '@/model/history'
import type { Report } from '@/model/report'
import { speeds, type Action, type AppRefusal } from '@/model/run'
import { roles } from '@/model/roles'
import { workKinds } from '@/model/signals'
import { machineStates } from '@/model/state'
import {
  alarmSchema,
  count,
  deskActionSchema,
  downtimeSchema,
  id,
  orderSchema,
  reasonTotalSchema,
  serviceStateSchema,
  time,
  workSchema,
} from './deskSchemas'
import {
  barSchema,
  challengeStatusSchema,
  defectTotalSchema,
  figuresSchema,
  machineTotalsSchema,
  oeeSchema,
  periodSchema,
  reliabilitySchema,
} from './reportSchemas'

/** Everything the app and the worker say to each other. Both sides check what they receive. */

const commandSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('stop'), machineId: id }),
  z.strictObject({ type: z.literal('start'), machineId: id }),
  z.strictObject({ type: z.literal('repair'), machineId: id }),
  z.strictObject({ type: z.literal('staff'), machineId: id }),
  z.strictObject({ type: z.literal('maintain'), machineId: id }),
  z.strictObject({
    type: z.literal('reject'),
    machineId: id,
    defectId: id,
    pieces: z.number(),
  }),
  z.strictObject({ type: z.literal('causeFault'), machineId: id, faultId: id }),
  z.strictObject({ type: z.literal('cutPower'), seconds: z.int().min(1).max(86_400) }),
  z.strictObject({ type: z.literal('delayMaterial'), seconds: z.int().min(1).max(86_400) }),
]) satisfies z.ZodType<Command>

const state = z.enum(machineStates)

const machineHistorySchema = z.strictObject({
  machineId: id,
  segments: z.array(
    z.strictObject({
      id,
      state,
      start: time,
      end: time.nullable(),
      chainId: id.nullable(),
      product: id.nullable(),
      changeover: z.boolean(),
      service: z.boolean(),
    }),
  ),
}) satisfies z.ZodType<MachineHistory>

const chainSchema = z.strictObject({ id, causeId: id.nullable() }) satisfies z.ZodType<Chain>

const actionSchema = z.strictObject({
  time,
  by: z.enum(['simulation', ...roles]),
  command: z.union([commandSchema, deskActionSchema]),
}) satisfies z.ZodType<Action>

export const historySchemas = {
  machines: z.array(machineHistorySchema),
  chains: z.array(chainSchema),
  actions: z.array(actionSchema),
}

export const speedSchema = z.literal(speeds)
export const roleSchema = z.enum(roles)

const shiftSchema = z.strictObject({ name: z.string(), start: time, end: time })

/* From the app */

const requestSchema = z.discriminatedUnion('type', [
  /** The saved runs and previews for the start page. */
  z.strictObject({ type: z.literal('home') }),
  /**
   * Continue the saved run of a factory, or begin a new one.
   * A save that is missing or unusable quietly becomes a new run.
   */
  z.strictObject({
    type: z.literal('open'),
    factoryId: id,
    mode: z.enum(['continue', 'new']),
    /** Midnight of the visitor's own date, which a new run starts on. */
    today: z.int(),
    seed: z.int().optional(),
    /** For a new run with a goal, which brings its own seed. */
    challengeId: id.optional(),
    /** Where the page last saw the run, in case the final save was cut off. */
    seen: z.strictObject({ seed: z.int(), time }).optional(),
  }),
  /** Keep a factory from the builder. It may still have problems. */
  z.strictObject({ type: z.literal('saveFactory'), blueprint: blueprintSchema }),
  z.strictObject({ type: z.literal('deleteFactory'), factoryId: id }),
  /** Save and close, because the visitor went back to the start page. */
  z.strictObject({ type: z.literal('leave') }),
  z.strictObject({ type: z.literal('setSpeed'), speed: speedSchema }),
  z.strictObject({ type: z.literal('setPaused'), paused: z.boolean() }),
  /** Simulate a break or a night in one go. */
  z.strictObject({ type: z.literal('skipIdle') }),
  z.strictObject({ type: z.literal('command'), command: commandSchema }),
  /** Alarms, reasons, orders and targets. */
  z.strictObject({ type: z.literal('desk'), action: deskActionSchema }),
  z.strictObject({ type: z.literal('setRole'), role: roleSchema }),
  z.strictObject({ type: z.literal('setVisible'), visible: z.boolean() }),
  /** Any moment inside the wanted period will do. */
  z.strictObject({ type: z.literal('report'), period: periodSchema, at: time }),
])

export type Request = z.infer<typeof requestSchema>
export const envelopeSchema = z.strictObject({ id: z.int(), request: requestSchema })
export type Envelope = z.infer<typeof envelopeSchema>

/* From the worker */

const machineSnapshotSchema = z.strictObject({
  state,
  /** Pieces per minute. */
  speed: count,
  /** This shift, in pieces. */
  good: count,
  rejected: count,
  defects: z.array(count),
  readings: z.array(z.number()),
  control: z.enum(['free', 'stopped', 'broken', 'repairing']),
  /** What is being done to it, and when that is finished. */
  work: z.enum(workKinds).nullable(),
  workDoneAt: time.nullable(),
  /** Stations side by side that stand still, and those among them without an operator. */
  stationsOut: count,
  withoutOperator: count,
  /** Those that nobody is working on yet. */
  stationsToRepair: count,
  stationsToStaff: count,
  /** What it is set to make, or null when there is nothing to make. */
  product: id.nullable(),
})
export type MachineSnapshot = z.infer<typeof machineSnapshotSchema>

const snapshotSchema = z.strictObject({
  type: z.literal('snapshot'),
  factoryId: id,
  seed: z.int(),
  time,
  speed: speedSchema,
  paused: z.boolean(),
  role: roleSchema,
  /** Another tab has this run. */
  readOnly: z.boolean(),
  /** The other tab closed, so this one can take the run over. */
  canContinue: z.boolean(),
  /** False when the browser does not let the app store anything. */
  saving: z.boolean(),
  shift: shiftSchema,
  /** During a break or outside shifts: when work starts again. */
  resumesAt: time.nullable(),
  powerBackAt: time.nullable(),
  materialAt: time.nullable(),
  machines: z.array(machineSnapshotSchema),
  /** Pieces. */
  buffers: z.array(z.number()),
})
export type Snapshot = z.infer<typeof snapshotSchema>

const historySchema = z.strictObject({ type: z.literal('history'), ...historySchemas })
export type History = z.infer<typeof historySchema>

const ledgerSchema = z.strictObject({
  type: z.literal('ledger'),
  /** The newest first, with the machines that wait because of it. */
  alarms: z.array(alarmSchema.extend({ affected: z.array(id) })),
  downtime: z.array(downtimeSchema),
  /** Lost time by reason, the largest first. */
  reasons: z.strictObject({ shift: z.array(reasonTotalSchema), all: z.array(reasonTotalSchema) }),
  /** Open orders in the order they will be made, then closed ones, the newest first. */
  orders: z.array(
    orderSchema.extend({
      /** Predicted from the recent speed. Null once it is closed. */
      readyAt: time.nullable(),
      late: z.boolean(),
    }),
  ),
  /** Good finished units per shift. */
  target: count,
  /** Of the line, this shift. Measured at the bottleneck. */
  oee: oeeSchema,
  /** The most urgent first. */
  services: z.array(serviceStateSchema),
  /** Repairs and preventive work, the newest first. */
  works: z.array(workSchema),
  /** Finished units an hour, from the last planned minutes. */
  recentSpeed: count,
  /** Null when the run was not started for a challenge. */
  challenge: challengeStatusSchema.nullable(),
})
export type Ledger = z.infer<typeof ledgerSchema>

const reportSchema = z.strictObject({
  period: periodSchema,
  start: time,
  end: time,
  shiftName: z.string().nullable(),
  ongoing: z.boolean(),
  previousAt: time.nullable(),
  nextAt: time.nullable(),
  figures: figuresSchema,
  before: figuresSchema.nullable(),
  bars: z.array(barSchema),
  machines: z.array(machineTotalsSchema),
  reasons: z.array(reasonTotalSchema),
  defects: z.array(defectTotalSchema),
  reliability: z.array(reliabilitySchema),
  ribbon: z.array(machineHistorySchema).nullable(),
}) satisfies z.ZodType<Report>

const previewSchema = z.strictObject({
  shift: shiftSchema,
  machines: z.array(machineHistorySchema),
})
export type Preview = z.infer<typeof previewSchema>

const saveSummarySchema = z.strictObject({ factoryId: id, seed: z.int(), time })
/** Saves are at most ten seconds apart, which is ten minutes at the highest speed. */
export const longestCatchUp = 20 * 60

export type SaveSummary = z.infer<typeof saveSummarySchema>

const resultSchema = z.union([
  z.strictObject({ ok: z.literal(true) }),
  z.strictObject({ ok: z.literal(false), reason: z.string() }),
])

export type Result = { ok: true } | { ok: false; reason: AppRefusal }

export const replySchema = z.discriminatedUnion('type', [
  snapshotSchema,
  /** Sent only when it changed, because it grows. */
  historySchema,
  /** Sent once a simulated minute, and after every action. */
  ledgerSchema,
  z.strictObject({ type: z.literal('result'), id: z.int(), result: resultSchema }),
  z.strictObject({
    type: z.literal('home'),
    id: z.int(),
    /** Newest first. */
    saves: z.array(saveSummarySchema),
    previews: z.record(z.string(), previewSchema),
    /** Factories from the builder. */
    custom: z.array(blueprintSchema),
    /** Whether this browser keeps them. */
    saving: z.boolean(),
  }),
  /** The drawing of the factory that is opening, when it is one from the builder. */
  z.strictObject({ type: z.literal('drawing'), blueprint: blueprintSchema }),
  /** Null while the past data is still being made. */
  z.strictObject({ type: z.literal('report'), id: z.int(), report: reportSchema.nullable() }),
  /** How far the past data is. At 1 a report can be asked for. */
  z.strictObject({ type: z.literal('past'), share: z.number(), failed: z.boolean() }),
  z.strictObject({ type: z.literal('crashed'), message: z.string() }),
])

export type Reply =
  | Exclude<z.infer<typeof replySchema>, { type: 'result' }>
  | { type: 'result'; id: number; result: Result }
