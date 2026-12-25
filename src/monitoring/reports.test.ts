import { describe, expect, it } from 'vitest'
import type { ShiftTotals } from '@/model/report'
import { noStates } from './oee'
import { dayOf, makeReport, weekOf } from './reports'
import { testRules } from './testRules'

const hour = 3600
const day = 24 * hour
const utc = (...date: [number, number, number]) => Date.UTC(...date) / 1000

/** Two shifts of one hour each a day. The last machine makes 90 good and 10 rejected pieces. */
const shift = (start: number, changes: Partial<ShiftTotals> = {}): ShiftTotals => ({
  name: 'shift',
  start,
  end: start + 8 * hour,
  target: 100,
  hours: [
    {
      start,
      end: start + hour,
      machines: [0, 1, 2].map((row) => ({
        states: { ...noStates(), running: 1800, down: 1800 },
        good: row === 2 ? 90 : 900,
        rejected: row === 2 ? 10 : 0,
        defects: [row === 2 ? 10 : 0],
        failures: row === 1 ? 1 : 0,
        repairSeconds: row === 1 ? 600 : 0,
      })),
    },
  ],
  reasons: [{ reasonId: 'aJam', planned: false, seconds: 600, cost: 50, stops: 1 }],
  ordersDone: 1,
  ordersLate: 0,
  ...changes,
})

const monday = utc(2026, 11, 21)
const days = Array.from({ length: 9 }, (_, index) => monday + index * day)
const shifts = days.flatMap((start) => [shift(start + 7 * hour), shift(start + 15 * hour)])
const rules = testRules()
const report = (period: 'shift' | 'day' | 'week', at: number, now = monday + 30 * day) =>
  makeReport(shifts, rules, period, at, now)

describe('makeReport', () => {
  it('knows on which day a week begins', () => {
    expect(weekOf(utc(2026, 11, 27) + 23 * hour)).toBe(monday)
    expect(weekOf(monday)).toBe(monday)
    expect(dayOf(monday + 5 * hour)).toBe(monday)
  })

  it('adds up a week and compares it with the one before', () => {
    const week = report('week', monday + 3 * day)
    expect(week?.figures).toMatchObject({
      good: 14 * 90,
      target: 1400,
      rejected: 140,
      stopped: 8400,
      cost: 700,
      ordersDone: 14,
    })
    // Measured at the first machine: 50% x 50% x 100%.
    expect(week?.figures.oee.value).toBeCloseTo(0.25, 10)
    expect(week?.bars).toHaveLength(7)
    expect(week?.bars[0]).toMatchObject({ good: 180, rejected: 20, target: 200 })
    expect(week?.defects).toEqual([{ machineId: 'c', defectId: 'cBent', units: 140 }])
    // Over everything that is known: 18 shifts with half an hour of running each.
    expect(week?.reliability[1]).toEqual({
      running: 9 * hour,
      failures: 18,
      mtbf: hour / 2,
      mttr: 600,
    })
    expect(week?.reasons).toEqual([
      { reasonId: 'aJam', planned: false, seconds: 8400, cost: 700, stops: 14 },
    ])
    expect(week?.before).toBeNull()
    expect(report('week', monday + 8 * day)?.before?.good).toBe(14 * 90)
  })

  it('leads to the periods next to it', () => {
    const first = report('shift', 0)
    expect(first).toMatchObject({ start: monday + 7 * hour, previousAt: null })
    expect(first?.nextAt).toBe(monday + 15 * hour)
    expect(report('shift', monday + day)?.start).toBe(monday + day + 7 * hour)
    const second = report('day', monday + day)
    expect(second?.previousAt).toBe(monday + 15 * hour)
    expect(second?.nextAt).toBe(monday + 2 * day + 7 * hour)
    expect(report('day', monday + 100 * day)?.nextAt).toBeNull()
  })

  it('takes the last day with work for a moment in the night after it', () => {
    const night = monday + 9 * day + hour
    expect(report('day', night)?.start).toBe(monday + 8 * day)
    expect(report('shift', night)?.start).toBe(monday + 8 * day + 15 * hour)
  })

  it('says when a period is not over yet', () => {
    const now = monday + 8 * day + 16 * hour
    expect(report('shift', now, now)?.ongoing).toBe(true)
    expect(report('shift', now - 8 * hour, now)?.ongoing).toBe(false)
    expect(report('week', now, now)?.ongoing).toBe(true)
  })

  it('leaves out days without work, and has nothing to say without shifts', () => {
    expect(makeReport([shift(monday)], rules, 'week', monday, monday)?.bars).toHaveLength(1)
    expect(makeReport([], rules, 'week', monday, monday)).toBeNull()
  })
})
