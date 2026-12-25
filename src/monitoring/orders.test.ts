import { describe, expect, it } from 'vitest'
import {
  addOrder,
  createOrderBook,
  forecast,
  moveOrder,
  observeOrders,
  recentSpeed,
} from './orders'
import { testRules, testSignal } from './testRules'

const rules = testRules()
const waiting = (book: ReturnType<typeof createOrderBook>) =>
  book.orders.filter(({ state }) => state === 'waiting').map(({ id }) => id)

describe('the order queue', () => {
  it('starts with work to do and orders waiting', () => {
    const book = createOrderBook(rules, 0, 0)
    expect(book.orders[0]).toMatchObject({ state: 'running', by: 'demo' })
    expect(waiting(book)).toHaveLength(3)
    expect(book.orders.every(({ dueAt }) => dueAt > 3600)).toBe(true)
  })

  it('puts an urgent order before the others that wait', () => {
    const book = createOrderBook(rules, 0, 0)
    const before = waiting(book)
    addOrder(book, { productId: 'red', quantity: 5, dueAt: 9999, urgent: true })
    addOrder(book, { productId: 'red', quantity: 5, dueAt: 9999, urgent: true })
    addOrder(book, { productId: 'red', quantity: 5, dueAt: 9999, urgent: false })
    expect(waiting(book)).toEqual([5, 6, ...before, 7])
  })

  it('moves an order one place, but never past the end or the one being made', () => {
    const book = createOrderBook(rules, 0, 0)
    const [first = 0, second = 0, third = 0] = waiting(book)
    expect(moveOrder(book, third, -1)).toBe(true)
    expect(waiting(book)).toEqual([first, third, second])
    expect(moveOrder(book, first, -1)).toBe(false)
    expect(moveOrder(book, second, 1)).toBe(false)
  })

  it('asks for the next product once enough is made or on its way', () => {
    const book = createOrderBook(rules, 0, 0)
    const { productId, quantity } = book.orders[0] ?? { productId: '', quantity: 0 }
    const next = book.orders.find(({ state }) => state === 'waiting')?.productId
    // 20 pieces wait in the buffers, so 82 finished ones are enough for 102.
    const minute = (number: number, finished: number) =>
      observeOrders(
        book,
        rules,
        testSignal(
          number,
          [{ good: finished }, { good: finished }, { good: finished }].map((own) => ({
            ...own,
            product: productId,
          })),
        ),
      )
    expect(quantity).toBe(100)
    expect(minute(1, 81)).toEqual([])
    expect(minute(2, 82)).toEqual([{ row: 0, product: next }])
  })

  it('closes an order when the quantity is ready, and one that fell short when the line moves on', () => {
    const book = createOrderBook(rules, 0, 0)
    const [order] = book.orders
    const other = order?.productId === 'red' ? 'blue' : 'red'
    const own = { product: order?.productId ?? null }
    observeOrders(
      book,
      rules,
      testSignal(
        1,
        [own, own, own].map((item) => ({ ...item, good: 90 })),
      ),
    )
    expect(order).toMatchObject({ state: 'running', delivered: 90 })
    const moved = { product: other, good: 90 }
    observeOrders(book, rules, testSignal(2, [moved, moved, moved], [0, 0]))
    expect(order).toMatchObject({ state: 'done', delivered: 90, closedAt: 120 })
  })

  it('predicts from the recent speed, with a setup between products', () => {
    const book = createOrderBook(rules, 0, 0)
    const speed = recentSpeed(book, rules)
    expect(speed).toBeCloseTo(0.92)
    const [first, second] = book.orders
    const ready = forecast(book, rules, 1000)
    expect(ready.get(first?.id ?? 0)).toBe(Math.round(1000 + 100 / speed))
    expect(ready.get(second?.id ?? 0)).toBe(Math.round(1000 + 200 / speed + 60))

    book.recent = Array.from({ length: 60 }, () => 0)
    expect(recentSpeed(book, rules)).toBeCloseTo(0.46)
  })
})
