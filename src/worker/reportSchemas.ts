import { z } from 'zod'
import type { ChallengeStatus } from '@/model/challenge'
import {
  reportPeriods,
  type DefectTotal,
  type HourTotals,
  type MachineTotals,
  type Oee,
  type Reliability,
  type ReportBar,
  type ReportFigures,
  type ShiftTotals,
} from '@/model/report'
import { machineStates } from '@/model/state'
import { count, id, reasonTotalSchema, time } from './deskSchemas'

const states = z.record(z.enum(machineStates), count)
const share = z.number().min(0).nullable()

export const machineTotalsSchema = z.strictObject({
  states,
  good: z.number(),
  rejected: count,
  defects: z.array(count),
  failures: count,
  repairSeconds: count,
}) satisfies z.ZodType<MachineTotals>

const seconds = count.nullable()

export const reliabilitySchema = z.strictObject({
  running: count,
  failures: count,
  mtbf: seconds,
  mttr: seconds,
}) satisfies z.ZodType<Reliability>

export const defectTotalSchema = z.strictObject({
  machineId: id,
  defectId: id,
  units: count,
}) satisfies z.ZodType<DefectTotal>

export const hourTotalsSchema = z.strictObject({
  start: time,
  end: time,
  machines: z.array(machineTotalsSchema),
}) satisfies z.ZodType<HourTotals>

export const shiftTotalsSchema = z.strictObject({
  name: z.string(),
  start: time,
  end: time,
  target: count,
  hours: z.array(hourTotalsSchema),
  reasons: z.array(reasonTotalSchema),
  ordersDone: count,
  ordersLate: count,
}) satisfies z.ZodType<ShiftTotals>

export const oeeSchema = z.strictObject({
  planned: count,
  states,
  total: count,
  good: z.number(),
  idealSeconds: count,
  availability: share,
  performance: share,
  quality: share,
  value: share,
}) satisfies z.ZodType<Oee>

export const figuresSchema = z.strictObject({
  oee: oeeSchema,
  good: count,
  target: count,
  rejected: count,
  stopped: count,
  cost: count,
  ordersDone: count,
  ordersLate: count,
}) satisfies z.ZodType<ReportFigures>

export const barSchema = z.strictObject({
  start: time,
  end: time,
  good: count,
  rejected: count,
  target: count.nullable(),
  oee: share,
}) satisfies z.ZodType<ReportBar>

export const challengeStatusSchema = z.strictObject({
  id: z.string(),
  endsAt: z.number(),
  over: z.boolean(),
  reached: z.boolean(),
  delivered: z.number(),
  output: z.number(),
  oee: z.number().nullable(),
  cost: z.number(),
  points: z.strictObject({
    output: z.number(),
    oee: z.number(),
    cost: z.number(),
    total: z.number(),
  }),
}) satisfies z.ZodType<ChallengeStatus>

export const periodSchema = z.enum(reportPeriods)
