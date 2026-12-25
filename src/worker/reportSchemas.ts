import { z } from 'zod'
import {
  reportPeriods,
  type HourTotals,
  type MachineTotals,
  type Oee,
  type ReportBar,
  type ReportFigures,
  type ShiftTotals,
} from '@/model/report'
import { machineStates } from '@/model/state'
import { count, reasonTotalSchema, time } from './deskSchemas'

const states = z.record(z.enum(machineStates), count)
const share = z.number().min(0).nullable()

export const machineTotalsSchema = z.strictObject({
  states,
  good: count,
  rejected: count,
}) satisfies z.ZodType<MachineTotals>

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
  good: count,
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
  target: count.nullable(),
  oee: share,
}) satisfies z.ZodType<ReportBar>

export const periodSchema = z.enum(reportPeriods)
