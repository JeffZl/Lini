import type { HourTotals, MachineTotals, Oee, ShiftTotals } from '@/model/report'
import type { LineSignal } from '@/model/signals'
import { listDowntime, totalByReason, type Reasons } from './downtime'
import type { StopHistory } from './history'
import { addTotals, noTotals, oeeOf } from './oee'
import { failuresBetween, type MaintenanceBook } from './maintenance'
import type { OrderBook } from './orders'
import type { Rules } from './rules'

/** Hourly totals, which stay after the detailed history is forgotten. */
export interface TotalsBook {
  /** When the run began. */
  since: number
  /** Finished shifts whose stops may already be forgotten. They no longer change. */
  shifts: ShiftTotals[]
  /** Finished hours of the shifts after those. */
  hours: HourTotals[]
  /** The hour going on, with the counters at its start. */
  hour: HourBegin
  /** The target each of those shifts ended with. */
  targets: { start: number; target: number }[]
}

interface HourBegin {
  start: number
  good: number[]
  rejected: number[]
  defects: number[][]
}

/** What the totals are worked out from. */
export interface Sources {
  history: StopHistory
  reasons: Reasons
  orderBook: OrderBook
  maintenance: MaintenanceBook
}

const hour = 3600
const day = 24 * hour
/** Shorter than the history, so every stop of a shift is still known when it is closed. */
const openFor = 6 * day
/** A little over eight weeks. */
const keepFor = 63 * day

export const createTotals = (rules: Rules, time: number): TotalsBook => ({
  since: time,
  shifts: [],
  hours: [],
  hour: {
    start: time,
    good: rules.machines.map(() => 0),
    rejected: rules.machines.map(() => 0),
    defects: rules.machines.map(({ defects }) => defects.map(() => 0)),
  },
  targets: [],
})

/** Call once for every simulated minute. */
export function observeTotals(
  book: TotalsBook,
  sources: Sources,
  rules: Rules,
  signal: LineSignal,
) {
  const time = signal.time + 1
  const before = rules.shiftAt(book.hour.start).start
  const newShift = rules.shiftAt(time).start !== before
  if (time % hour !== 0 && !newShift) return

  const finished = hourSoFar(book, sources, signal)
  if (hasWork(finished)) book.hours.push(finished)
  book.hour = {
    start: time,
    good: signal.machines.map(({ good }) => good),
    rejected: signal.machines.map(({ rejected }) => rejected),
    defects: signal.machines.map(({ defects }) => [...defects]),
  }
  if (!newShift) return
  book.targets.push({ start: before, target: sources.orderBook.target })
  closeShifts(book, sources, rules, time)
}

/** Moves shifts that are about to be forgotten to the finished ones. */
function closeShifts(book: TotalsBook, sources: Sources, rules: Rules, time: number) {
  const old = time - openFor
  if (!book.hours.some(({ start }) => start < old)) return
  const closed = openShifts(book, sources, rules, time).filter(({ end }) => end < old)
  const last = closed.at(-1)
  if (!last) return
  book.shifts = [...book.shifts, ...closed].filter(({ start }) => start > time - keepFor)
  book.hours = book.hours.filter(({ start }) => start >= last.end)
  book.targets = book.targets.filter(({ start }) => start >= last.end)
}

const hasWork = ({ start, end, machines }: HourTotals) =>
  machines.some(({ states, good }) => states.idle < end - start || good !== 0)

function hourSoFar(
  book: TotalsBook,
  { history, maintenance }: Pick<Sources, 'history' | 'maintenance'>,
  signal: LineSignal,
): HourTotals {
  const { start, good, rejected, defects } = book.hour
  const end = signal.time + 1
  return {
    start,
    end,
    machines: signal.machines.map((own, row): MachineTotals => {
      const totals = noTotals()
      totals.good = own.good - (good[row] ?? 0)
      totals.rejected = own.rejected - (rejected[row] ?? 0)
      totals.defects = own.defects.map((pieces, defect) => pieces - (defects[row]?.[defect] ?? 0))
      const machineId = history.machines[row]?.machineId ?? ''
      Object.assign(totals, failuresBetween(maintenance, machineId, start, end))
      const segments = history.machines[row]?.segments ?? []
      for (let index = segments.length - 1; index >= 0; index--) {
        const segment = segments[index]
        if (!segment) break
        const until = Math.min(segment.end ?? end, end)
        if (until <= start) break
        totals.states[segment.state] += until - Math.max(segment.start, start)
      }
      return totals
    }),
  }
}

/** Every shift so far, the oldest first. The last one may still be going on. */
export function listShifts(
  book: TotalsBook,
  sources: Sources,
  rules: Rules,
  signal: LineSignal,
): ShiftTotals[] {
  const now = hourSoFar(book, sources, signal)
  const time = signal.time + 1
  return [...book.shifts, ...openShifts(book, sources, rules, time, hasWork(now) ? [now] : [])]
}

/** The line's OEE since this shift began, measured at the bottleneck. */
export function shiftOee(
  book: TotalsBook,
  sources: Pick<Sources, 'history' | 'maintenance'>,
  rules: Rules,
  signal: LineSignal,
): Oee {
  const { start } = rules.shiftAt(signal.time + 1)
  const hours = [...book.hours, hourSoFar(book, sources, signal)]
  const own = hours.filter((item) => item.start >= start)
  return oeeOf(
    addTotals(own.flatMap(({ machines }) => machines[rules.bottleneck] ?? [])),
    rules.fullSpeed,
  )
}

function openShifts(
  book: TotalsBook,
  { history, reasons, orderBook }: Sources,
  rules: Rules,
  time: number,
  extra: HourTotals[] = [],
): ShiftTotals[] {
  const shifts: ShiftTotals[] = []
  for (const hours of [...book.hours, ...extra]) {
    const { name, start, end } = rules.shiftAt(hours.start)
    const last = shifts.at(-1)
    if (last?.start === start) {
      last.hours.push(hours)
      continue
    }
    shifts.push({
      name,
      start,
      end,
      target: book.targets.find((item) => item.start === start)?.target ?? orderBook.target,
      hours: [hours],
      reasons: [],
      ordersDone: 0,
      ordersLate: 0,
    })
  }

  const stops = listDowntime(history, reasons, rules, time)
  shifts.forEach((shift, index) => {
    // What happens between two shifts belongs to the first.
    const next = shifts[index + 1]?.start ?? Infinity
    const inShift = (moment: number) => moment >= shift.start && moment < next
    shift.reasons = totalByReason(stops.filter(({ start }) => inShift(start)))
    for (const { state, closedAt, dueAt } of orderBook.orders) {
      // An order that ends with the shift is noted in the next second.
      if (state !== 'done' || closedAt === null || !inShift(closedAt - 1)) continue
      shift.ordersDone++
      if (closedAt > dueAt) shift.ordersLate++
    }
  })
  return shifts
}
