import type { Order } from '@/model/desk'
import type { LineSignal } from '@/model/signals'
import type { Rules } from './rules'

/** What a machine at the start of the line should make from now on. */
export interface NextProduct {
  row: number
  product: string | null
}

/** Orders of one product that go down the line together. */
interface Batch {
  /** Null while there is nothing to make. */
  productId: string | null
  orderIds: number[]
  /** The good counter of each machine when it began, or null before that. */
  from: (number | null)[]
}

export interface OrderBook {
  /** Waiting orders stand in the order they will be made. */
  orders: Order[]
  /** What is in the line, oldest first. */
  batches: Batch[]
  nextId: number
  /** The finished unit counter a minute ago. */
  counted: number
  /** Finished units in each of the last planned minutes. */
  recent: number[]
  /** Good finished units per shift. */
  target: number
  shiftStart: number
}

/** Rejects vary, so a little more goes in than was ordered. */
const allowance = 1.02
const waitingWanted = 4
const recentMinutes = 120
const mostOrders = 50
/** Lines rarely reach full speed all day. */
const usualShare = 0.92
const usualMinutes = 60
const keepFor = 7 * 24 * 3600

export function createOrderBook(rules: Rules, seed: number, time: number): OrderBook {
  const book: OrderBook = {
    orders: [],
    batches: [],
    nextId: 1 + (seed % rules.products.length),
    counted: 0,
    recent: [],
    target: rules.shiftTarget,
    shiftStart: rules.shiftAt(time).start,
  }
  topUp(book, rules, time)
  planNext(book, rules, time)
  const first = book.batches[0]
  // Whatever is in the buffers already belongs to the first product.
  if (first) first.from = rules.machines.map((_, row) => -(rules.startLevels[row] ?? 0))
  return book
}

/** Call once for every simulated minute. Answers with the products to make next, where they change. */
export function observeOrders(book: OrderBook, rules: Rules, signal: LineSignal): NextProduct[] {
  const time = signal.time + 1
  deliver(book, signal, time)
  if (rules.isPlanned(signal.time)) {
    const last = signal.machines.at(-1)?.good ?? 0
    book.recent = [...book.recent, last - book.counted].slice(-recentMinutes)
  }
  book.counted = signal.machines.at(-1)?.good ?? 0
  followMaterial(book, rules, signal, time)

  const shiftStart = rules.shiftAt(time).start
  if (shiftStart !== book.shiftStart) {
    book.shiftStart = shiftStart
    topUp(book, rules, time)
  }
  book.orders = book.orders.filter(({ closedAt }) => closedAt === null || closedAt > time - keepFor)

  return rules.sources.flatMap((row) => supply(book, rules, signal, row, time) ?? [])
}

/** Lets a branch begin the next batch once enough of this one is made or on its way. */
function supply(
  book: OrderBook,
  rules: Rules,
  signal: LineSignal,
  row: number,
  time: number,
): NextProduct | undefined {
  const current = book.batches.findLastIndex(({ from }) => typeof from[row] === 'number')
  const batch = book.batches[current]
  if (!batch) return undefined
  const ordered = ordersOf(book, batch).reduce((sum, { quantity }) => sum + quantity, 0)
  const next = book.batches[current + 1]
  // A branch that went on to the next product may have made too little. More parts from
  // the others would never find a counterpart.
  const wanted = rules.sources
    .filter((other) => typeof next?.from[other] === 'number')
    .reduce(
      (least, other) => Math.min(least, expectedUnits(batch, rules, signal, other, next)),
      ordered * allowance,
    )
  if (batch.productId !== null && expectedUnits(batch, rules, signal, row) < wanted)
    return undefined
  if (current === book.batches.length - 1) planNext(book, rules, time)
  const following = book.batches[current + 1]
  if (!following) return undefined
  following.from[row] = signal.machines[row]?.good ?? 0
  return { row, product: following.productId }
}

/** Finished units of a batch that one branch is good for: ready, or still on their way. */
function expectedUnits(
  batch: Batch,
  rules: Rules,
  { machines, buffers }: LineSignal,
  source: number,
  next?: Batch,
): number {
  let units = 0
  for (let row: number | null = source; row !== null; row = rules.machines[row]?.after ?? null) {
    const from = batch.from[row]
    if (from === null || from === undefined) continue
    // Pieces taken out by hand may belong to the batch before.
    const good = machines[row]?.good ?? 0
    /** What it already made of the next product, which waits behind the rest. */
    const newer = Math.max(0, good - (next?.from[row] ?? good))
    const made = Math.max(0, good - from - newer)
    const level = buffers[row]
    const waiting = level === undefined ? made : Math.min(Math.max(0, level - newer), made)
    const { state } = machines[row] ?? {}
    const { inWork = 0, unitsPerPiece = 0 } = rules.machines[row] ?? {}
    const working = newer === 0 && (state === 'running' || state === 'blocked') ? inWork : 0
    units += (waiting + working) * unitsPerPiece
  }
  return units
}

const ordersOf = (book: OrderBook, batch: Batch) =>
  batch.orderIds.flatMap((id) => book.orders.find((order) => order.id === id) ?? [])

/** Books what was finished in the last minute to the oldest open order. */
function deliver(book: OrderBook, signal: LineSignal, time: number) {
  let units = (signal.machines.at(-1)?.good ?? 0) - book.counted
  const batch = book.batches[0]
  if (!batch) return
  const orders = ordersOf(book, batch)
  orders.forEach((order, index) => {
    const isLast = index === orders.length - 1
    // The last one also gets what was made on top.
    const share = isLast ? units : Math.min(units, Math.max(0, order.quantity - order.delivered))
    order.delivered += share
    units -= share
    if (order.delivered >= order.quantity && order.closedAt === null) close(order, time)
  })
}

function close(order: Order, time: number) {
  order.state = 'done'
  order.closedAt = time
}

/** Notes which machines have moved on to the next batch. */
function followMaterial(book: OrderBook, rules: Rules, { machines }: LineSignal, time: number) {
  machines.forEach(({ product, good }, row) => {
    if (rules.sources.includes(row)) return
    const current = book.batches.findLastIndex(({ from }) => typeof from[row] === 'number')
    const next = book.batches.findIndex(
      ({ productId }, index) => index > current && productId === product,
    )
    if (next < 0 || book.batches[current]?.productId === product) return
    for (let index = current + 1; index <= next; index++) {
      const batch = book.batches[index]
      if (batch) batch.from[row] = good
    }
  })
  // Once the last machine moves on, nothing more will come for the old batch.
  const last = machines.length - 1
  while (typeof book.batches[1]?.from[last] === 'number') {
    const [finished] = book.batches.splice(0, 1)
    if (!finished) return
    for (const order of ordersOf(book, finished)) if (order.closedAt === null) close(order, time)
  }
}

/** Adds the next order to the newest batch, or begins a new one when the product changes. */
function planNext(book: OrderBook, rules: Rules, time: number) {
  const order = book.orders.find(({ state }) => state === 'waiting')
  const productId = order?.productId ?? null
  if (order) {
    order.state = 'running'
    order.startedAt = time
  }
  const newest = book.batches.at(-1)
  if (newest?.productId === productId) {
    if (order) newest.orderIds.push(order.id)
    return
  }
  book.batches.push({
    productId,
    orderIds: order ? [order.id] : [],
    from: rules.machines.map(() => null),
  })
}

/* The queue */

const isOpen = ({ state }: Order) => state === 'running' || state === 'waiting'

/** New orders at the start of each shift, so the line does not run dry. */
function topUp(book: OrderBook, rules: Rules, time: number) {
  while (book.orders.filter(({ state }) => state === 'waiting').length < waitingWanted) {
    const number = book.nextId
    const product = rules.products[number % rules.products.length]
    const quantity = rules.orderSizes[number % rules.orderSizes.length]
    if (!product || quantity === undefined) return
    const order = newOrder(book, { productId: product.id, quantity, urgent: false, dueAt: 0 })
    book.orders.push(order)
    // Trucks leave at the end of a shift. This one leaves an hour or more after it should be ready.
    const ready = forecast(book, rules, time).get(order.id) ?? time
    order.dueAt = rules.shiftEndAfter(ready + 3600)
    order.by = 'demo'
  }
}

type Wish = Pick<Order, 'productId' | 'quantity' | 'dueAt' | 'urgent'>

function newOrder(book: OrderBook, wish: Wish): Order {
  return {
    id: book.nextId++,
    ...wish,
    by: 'person',
    state: 'waiting',
    startedAt: null,
    closedAt: null,
    delivered: 0,
  }
}

/** An urgent order goes before all waiting orders that are not. */
export function addOrder(book: OrderBook, wish: Wish) {
  const order = newOrder(book, wish)
  const before = wish.urgent
    ? book.orders.findIndex(({ state, urgent }) => state === 'waiting' && !urgent)
    : -1
  if (before < 0) book.orders.push(order)
  else book.orders.splice(before, 0, order)
}

export const queueIsFull = (book: OrderBook) => book.orders.filter(isOpen).length >= mostOrders

/** Swaps a waiting order with its neighbour in the queue. Returns false at either end. */
export function moveOrder(book: OrderBook, orderId: number, by: -1 | 1): boolean {
  const places = book.orders.flatMap(({ state }, place) => (state === 'waiting' ? [place] : []))
  const from = places.findIndex((place) => book.orders[place]?.id === orderId)
  const here = places[from]
  const there = places[from + by]
  if (here === undefined || there === undefined) return false
  const [order, other] = [book.orders[here], book.orders[there]]
  if (!order || !other) return false
  book.orders[here] = other
  book.orders[there] = order
  return true
}

/* Looking ahead */

/**
 * Finished units a second, from how the line really did lately. An hour at the usual
 * speed counts as well, so one stop does not make every order look late.
 */
export function recentSpeed({ recent }: OrderBook, rules: Rules): number {
  const usual = rules.ratedSpeed * usualShare * 60
  const made = recent.reduce((sum, units) => sum + units, 0) + usual * usualMinutes
  return made / (recent.length + usualMinutes) / 60
}

/** When each open order should be ready, by order id. */
export function forecast(book: OrderBook, rules: Rules, time: number): Map<number, number> {
  const speed = recentSpeed(book, rules)
  const ready = new Map<number, number>()
  let work = 0
  let product: string | null | undefined
  for (const state of ['running', 'waiting'] as const) {
    for (const order of book.orders) {
      if (order.state !== state) continue
      if (product !== undefined && product !== order.productId) work += rules.setupSeconds
      product = order.productId
      work += Math.max(0, order.quantity - order.delivered) / speed
      ready.set(order.id, rules.finishAfter(time, work))
    }
  }
  return ready
}
