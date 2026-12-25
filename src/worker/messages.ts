import { z } from 'zod'
import type { Command } from '@/model/commands'
import type { Chain, MachineHistory } from '@/model/history'
import { speeds, type Action, type AppRefusal } from '@/model/run'
import { machineStates } from '@/model/state'

/** Everything the app and the worker say to each other. Both sides check what they receive. */

const id = z.string().min(1).max(80)
const time = z.number()
const count = z.number().min(0)

const commandSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('stop'), machineId: id }),
  z.strictObject({ type: z.literal('start'), machineId: id }),
  z.strictObject({ type: z.literal('repair'), machineId: id }),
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
    }),
  ),
}) satisfies z.ZodType<MachineHistory>

const chainSchema = z.strictObject({ id, causeId: id.nullable() }) satisfies z.ZodType<Chain>

const actionSchema = z.strictObject({
  time,
  by: z.enum(['simulation', 'person']),
  command: commandSchema,
}) satisfies z.ZodType<Action>

export const historySchemas = {
  machines: z.array(machineHistorySchema),
  chains: z.array(chainSchema),
  actions: z.array(actionSchema),
}

export const speedSchema = z.literal(speeds)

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
    /** Where the page last saw the run, in case the final save was cut off. */
    seen: z.strictObject({ seed: z.int(), time }).optional(),
  }),
  /** Save and close, because the visitor went back to the start page. */
  z.strictObject({ type: z.literal('leave') }),
  z.strictObject({ type: z.literal('setSpeed'), speed: speedSchema }),
  z.strictObject({ type: z.literal('setPaused'), paused: z.boolean() }),
  /** Simulate a break or a night in one go. */
  z.strictObject({ type: z.literal('skipIdle') }),
  z.strictObject({ type: z.literal('command'), command: commandSchema }),
  z.strictObject({ type: z.literal('setVisible'), visible: z.boolean() }),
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
  readings: z.array(z.number()),
  control: z.enum(['free', 'stopped', 'broken', 'repairing']),
  repairedAt: time.nullable(),
})
export type MachineSnapshot = z.infer<typeof machineSnapshotSchema>

const snapshotSchema = z.strictObject({
  type: z.literal('snapshot'),
  factoryId: id,
  seed: z.int(),
  time,
  speed: speedSchema,
  paused: z.boolean(),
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
  z.strictObject({ type: z.literal('result'), id: z.int(), result: resultSchema }),
  z.strictObject({
    type: z.literal('home'),
    id: z.int(),
    /** Newest first. */
    saves: z.array(saveSummarySchema),
    previews: z.record(z.string(), previewSchema),
  }),
  z.strictObject({ type: z.literal('crashed'), message: z.string() }),
])

export type Reply =
  | Exclude<z.infer<typeof replySchema>, { type: 'result' }>
  | { type: 'result'; id: number; result: Result }
