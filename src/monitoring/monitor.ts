import type { DeskAction, DeskRefusal } from '@/model/desk'
import type { LineSignal, StateChange } from '@/model/signals'
import { createAlarmBook, observeAlarms, type AlarmBook } from './alarms'
import { listDowntime, type Reasons } from './downtime'
import { createHistory, observeChanges, type StopHistory } from './history'
import {
  addOrder,
  createOrderBook,
  moveOrder,
  observeOrders,
  queueIsFull,
  type OrderBook,
} from './orders'
import { createMaintenance, observeMaintenance, type MaintenanceBook } from './maintenance'
import type { Rules } from './rules'
import { createTotals, observeTotals, type TotalsBook } from './totals'

/** Everything monitoring remembers. Plain data, saved with the run. */
export interface Monitor {
  history: StopHistory
  alarmBook: AlarmBook
  reasons: Reasons
  orderBook: OrderBook
  totals: TotalsBook
  maintenance: MaintenanceBook
  /** Counters at the start of the current shift, so its output can be told apart. */
  shift: { start: number; good: number[]; rejected: number[] }
}

/** The meters show how many seconds each machine ran since it was last serviced. */
export function createMonitor(
  rules: Rules,
  seed: number,
  time: number,
  meters: readonly number[] = rules.machines.map(() => 0),
): Monitor {
  const orderBook = createOrderBook(rules, seed, time)
  return {
    history: createHistory(
      rules.machines.map(({ id }) => id),
      time,
      orderBook.batches[0]?.productId ?? null,
    ),
    alarmBook: createAlarmBook(rules),
    reasons: {},
    orderBook,
    totals: createTotals(rules, time),
    maintenance: createMaintenance(meters),
    shift: {
      start: rules.shiftAt(time).start,
      good: rules.machines.map(() => 0),
      rejected: rules.machines.map(() => 0),
    },
  }
}

export const observe = (monitor: Monitor, rules: Rules, changes: readonly StateChange[]) => {
  observeChanges(monitor.history, rules, changes)
}

/** Call once for every simulated minute. Answers with the products to make next, where they change. */
export function observeMinute(monitor: Monitor, rules: Rules, signal: LineSignal) {
  const start = rules.shiftAt(signal.time + 1).start
  if (start !== monitor.shift.start) {
    monitor.shift = {
      start,
      good: signal.machines.map(({ good }) => good),
      rejected: signal.machines.map(({ rejected }) => rejected),
    }
  }
  observeMaintenance(monitor.maintenance, monitor.history, rules, signal)
  observeTotals(monitor.totals, monitor, rules, signal)
  observeAlarms(monitor.alarmBook, monitor.history, rules, signal)
  if ((signal.time + 1) % 3600 === 0) forgetReasons(monitor)
  return observeOrders(monitor.orderBook, rules, signal)
}

function forgetReasons(monitor: Monitor) {
  const { reasons, history } = monitor
  const known = new Set(history.chains.map(({ id }) => id))
  const forgotten = Object.keys(reasons).some((chainId) => !known.has(chainId))
  if (!forgotten) return
  monitor.reasons = Object.fromEntries(
    Object.entries(reasons).filter(([chainId]) => known.has(chainId)),
  )
}

const mostUnits = 1_000_000
const furthest = 366 * 24 * 3600

/** Carries out desk work, or says why not. */
export function work(
  monitor: Monitor,
  rules: Rules,
  action: DeskAction,
  time: number,
): DeskRefusal | undefined {
  const { alarmBook, history, reasons, orderBook } = monitor
  const validQuantity = (units: number) =>
    Number.isInteger(units) && units >= 1 && units <= mostUnits

  switch (action.type) {
    case 'acknowledge': {
      const alarm = alarmBook.alarms.find(({ id }) => id === action.alarmId)
      if (!alarm) return 'unknownAlarm'
      if (alarm.state !== 'active') return 'alreadyAcknowledged'
      alarm.state = 'acknowledged'
      alarm.acknowledgedAt = time
      return undefined
    }
    case 'explain': {
      const stop = listDowntime(history, reasons, rules, time).find(
        ({ chainId }) => chainId === action.chainId,
      )
      if (!stop || stop.planned) return 'unknownStop'
      if (!reasonsFor(rules, stop.machineId).includes(action.reasonId)) return 'unknownReason'
      reasons[action.chainId] = action.reasonId
      return undefined
    }
    case 'addOrder': {
      const { productId, quantity, dueAt, urgent } = action
      if (!rules.products.some(({ id }) => id === productId)) return 'unknownProduct'
      if (!validQuantity(quantity)) return 'invalidQuantity'
      if (!(dueAt > time && dueAt < time + furthest)) return 'invalidDueTime'
      if (queueIsFull(orderBook)) return 'queueFull'
      addOrder(orderBook, { productId, quantity, dueAt, urgent })
      return undefined
    }
    case 'moveOrder':
      return moveOrder(orderBook, action.orderId, action.by) ? undefined : 'cannotMove'
    case 'cancelOrder': {
      const order = orderBook.orders.find(({ id }) => id === action.orderId)
      if (order?.state !== 'waiting') return 'orderNotWaiting'
      order.state = 'cancelled'
      order.closedAt = time
      return undefined
    }
    case 'setTarget':
      if (!validQuantity(action.units)) return 'invalidQuantity'
      orderBook.target = action.units
      return undefined
  }
}

/** The reasons that fit a stop: the machine's own first, then the general ones. */
export const reasonsFor = (rules: Rules, machineId: string | null): string[] => [
  ...(rules.machines.find(({ id }) => id === machineId)?.reasons ?? []),
  ...rules.reasons,
]
