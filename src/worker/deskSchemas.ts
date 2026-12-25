import { z } from 'zod'
import type {
  Alarm,
  DeskAction,
  Downtime,
  Order,
  ReasonTotal,
  ServiceState,
  Symptom,
  Work,
} from '@/model/desk'
import { workKinds } from '@/model/signals'
import { machineStates } from '@/model/state'

export const id = z.string().min(1).max(80)
export const time = z.number()
export const count = z.number().min(0)
const state = z.enum(machineStates)
const number = z.int().min(0)

const symptomSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('reading'),
    readingId: id,
    value: z.number(),
    limit: z.number(),
  }),
  z.strictObject({ kind: z.literal('rejects'), share: count }),
  z.strictObject({ kind: z.literal('stopped'), state }),
  z.strictObject({ kind: z.literal('stations'), out: number, of: number }),
]) satisfies z.ZodType<Symptom>

export const alarmSchema = z.strictObject({
  id,
  machineId: id.nullable(),
  level: z.enum(['warning', 'critical']),
  state: z.enum(['active', 'acknowledged', 'resolved']),
  symptoms: z.array(symptomSchema),
  openedAt: time,
  acknowledgedAt: time.nullable(),
  resolvedAt: time.nullable(),
  chainId: id.nullable(),
}) satisfies z.ZodType<Alarm>

export const downtimeSchema = z.strictObject({
  chainId: id,
  machineId: id.nullable(),
  state,
  start: time,
  end: time.nullable(),
  seconds: count,
  reasonId: id.nullable(),
  planned: z.boolean(),
  affected: z.array(z.strictObject({ machineId: id, seconds: count })),
  lostUnits: count,
  cost: count,
}) satisfies z.ZodType<Downtime>

export const reasonTotalSchema = z.strictObject({
  reasonId: id.nullable(),
  planned: z.boolean(),
  seconds: count,
  cost: count,
  stops: number,
}) satisfies z.ZodType<ReasonTotal>

export const workSchema = z.strictObject({
  id,
  machineId: id,
  kind: z.enum(workKinds),
  start: time,
  end: time.nullable(),
  failedAt: time.nullable(),
}) satisfies z.ZodType<Work>

export const serviceStateSchema = z.strictObject({
  machineId: id,
  ranFor: count,
  every: count,
  left: z.number(),
  urgency: z.enum(['due', 'soon', 'later']),
}) satisfies z.ZodType<ServiceState>

export const orderSchema = z.strictObject({
  id: number,
  productId: id,
  quantity: number,
  dueAt: time,
  urgent: z.boolean(),
  by: z.enum(['demo', 'person']),
  state: z.enum(['waiting', 'running', 'done', 'cancelled']),
  startedAt: time.nullable(),
  closedAt: time.nullable(),
  delivered: number,
}) satisfies z.ZodType<Order>

/** Numbers are checked again by monitoring, which can say what is wrong with them. */
export const deskActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('acknowledge'), alarmId: id }),
  z.strictObject({ type: z.literal('explain'), chainId: id, reasonId: id }),
  z.strictObject({
    type: z.literal('addOrder'),
    productId: id,
    quantity: z.number(),
    dueAt: z.number(),
    urgent: z.boolean(),
  }),
  z.strictObject({
    type: z.literal('moveOrder'),
    orderId: number,
    by: z.union([z.literal(-1), z.literal(1)]),
  }),
  z.strictObject({ type: z.literal('cancelOrder'), orderId: number }),
  z.strictObject({ type: z.literal('setTarget'), units: z.number() }),
]) satisfies z.ZodType<DeskAction>
