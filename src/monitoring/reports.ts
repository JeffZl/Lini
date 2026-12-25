import type { ReasonTotal } from '@/model/desk'
import type {
  DefectTotal,
  MachineTotals,
  Report,
  ReportBar,
  ReportFigures,
  ReportPeriod,
  ShiftTotals,
} from '@/model/report'
import { reliabilityOf } from './maintenance'
import { addTotals, oeeOf } from './oee'
import type { Rules } from './rules'

const day = 24 * 3600

export const dayOf = (time: number) => Math.floor(time / day) * day
/** 1 January 1970 was a Thursday, three days after a Monday. */
export const weekOf = (time: number) => Math.floor((time + 3 * day) / (7 * day)) * 7 * day - 3 * day

/** Adds up the shifts of one period. A night shift belongs to the day it began. */
export function makeReport(
  shifts: readonly ShiftTotals[],
  rules: Rules,
  period: ReportPeriod,
  at: number,
  now: number,
): Omit<Report, 'ribbon'> | null {
  const span = periodAt(shifts, period, at)
  if (!span) return null
  const { start, end } = span
  const own = within(shifts, start, end)
  const earlier = shifts.findLast((shift) => shift.start < start)
  const before = earlier && periodAt(shifts, period, earlier.start)
  const first = own[0]
  const last = own.at(-1)

  return {
    period,
    start,
    end,
    shiftName: period === 'shift' ? (first?.name ?? null) : null,
    ongoing: now < (period === 'shift' ? (last?.end ?? end) : end),
    previousAt: earlier?.start ?? null,
    nextAt: shifts.find((shift) => shift.start >= end)?.start ?? null,
    figures: figuresOf(own, rules),
    before: before ? figuresOf(within(shifts, before.start, before.end), rules) : null,
    bars: period === 'week' ? dayBars(own, start, rules) : hourBars(own, rules),
    machines: rules.machines.map((_, row) => machineTotals(own, row)),
    reasons: mergeReasons(own),
    defects: listDefects(own, rules),
    reliability: rules.machines.map((_, row) => reliabilityOf(machineTotals(shifts, row))),
  }
}

const within = (shifts: readonly ShiftTotals[], start: number, end: number) =>
  shifts.filter((shift) => shift.start >= start && shift.start < end)

/** The period around a moment, or the last one before it that had any work. */
function periodAt(shifts: readonly ShiftTotals[], period: ReportPeriod, at: number) {
  const shift = shifts.findLast(({ start }) => start <= at) ?? shifts[0]
  if (!shift) return undefined
  if (period === 'shift') {
    // Before work begins, a day leads to its own first shift instead of the last one before it.
    const later = shifts.find(({ start }) => start > at && dayOf(start) === dayOf(at))
    const { start, end } = at >= shift.end && later ? later : shift
    return { start, end }
  }
  const around = (time: number) =>
    period === 'day'
      ? { start: dayOf(time), end: dayOf(time) + day }
      : { start: weekOf(time), end: weekOf(time) + 7 * day }
  const wanted = around(at)
  return within(shifts, wanted.start, wanted.end).length > 0 ? wanted : around(shift.start)
}

const machineTotals = (shifts: readonly ShiftTotals[], row: number): MachineTotals =>
  addTotals(shifts.flatMap(({ hours }) => hours.flatMap(({ machines }) => machines[row] ?? [])))

const sum = <Item>(items: readonly Item[], value: (item: Item) => number) =>
  items.reduce((total, item) => total + value(item), 0)

/** Good pieces of the last machine, as finished units. */
const finished = (rules: Rules, pieces: number) =>
  pieces * (rules.machines.at(-1)?.unitsPerPiece ?? 0)

/** Rejects of all machines, as the finished units they would have become. */
const rejectedUnits = (rules: Rules, machines: readonly MachineTotals[]) =>
  machines.reduce(
    (total, { rejected }, row) => total + rejected * (rules.machines[row]?.unitsPerPiece ?? 0),
    0,
  )

const listDefects = (shifts: readonly ShiftTotals[], rules: Rules): DefectTotal[] =>
  rules.machines
    .flatMap(({ id, defects, unitsPerPiece }, row) => {
      const totals = machineTotals(shifts, row)
      return defects.map((defectId, defect) => ({
        machineId: id,
        defectId,
        units: (totals.defects[defect] ?? 0) * unitsPerPiece,
      }))
    })
    .filter(({ units }) => units > 0)
    .sort((a, b) => b.units - a.units)

function figuresOf(shifts: readonly ShiftTotals[], rules: Rules): ReportFigures {
  const machines = rules.machines.map((_, row) => machineTotals(shifts, row))
  const reasons = shifts.flatMap((shift) => shift.reasons)
  return {
    oee: oeeOf(machineTotals(shifts, rules.bottleneck), rules.fullSpeed),
    good: finished(rules, machines.at(-1)?.good ?? 0),
    target: sum(shifts, ({ target }) => target),
    rejected: rejectedUnits(rules, machines),
    stopped: sum(reasons, ({ seconds }) => seconds),
    cost: sum(reasons, ({ cost }) => cost),
    ordersDone: sum(shifts, ({ ordersDone }) => ordersDone),
    ordersLate: sum(shifts, ({ ordersLate }) => ordersLate),
  }
}

const hourBars = (shifts: readonly ShiftTotals[], rules: Rules): ReportBar[] =>
  shifts
    .flatMap(({ hours }) => hours)
    .map(({ start, end, machines }) => {
      const slowest = machines[rules.bottleneck]
      return {
        start,
        end,
        good: finished(rules, machines.at(-1)?.good ?? 0),
        rejected: rejectedUnits(rules, machines),
        target: null,
        oee: slowest ? oeeOf(slowest, rules.fullSpeed).value : null,
      }
    })

function dayBars(shifts: readonly ShiftTotals[], start: number, rules: Rules): ReportBar[] {
  return Array.from({ length: 7 }, (_, index) => start + index * day).flatMap((from) => {
    const own = within(shifts, from, from + day)
    if (own.length === 0) return []
    const { good, rejected, target, oee } = figuresOf(own, rules)
    return [{ start: from, end: from + day, good, rejected, target, oee: oee.value }]
  })
}

function mergeReasons(shifts: readonly ShiftTotals[]): ReasonTotal[] {
  const totals = new Map<string | null, ReasonTotal>()
  for (const reason of shifts.flatMap(({ reasons }) => reasons)) {
    const total = totals.get(reason.reasonId)
    if (!total) {
      totals.set(reason.reasonId, { ...reason })
      continue
    }
    total.seconds += reason.seconds
    total.cost += reason.cost
    total.stops += reason.stops
  }
  return [...totals.values()].sort((a, b) => b.seconds - a.seconds)
}
