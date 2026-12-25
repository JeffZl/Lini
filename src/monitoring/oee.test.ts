import { describe, expect, it } from 'vitest'
import type { MachineTotals } from '@/model/report'
import { addTotals, noStates, noTotals, oeeOf } from './oee'

const totals = (
  states: Partial<MachineTotals['states']>,
  good: number,
  rejected: number,
): MachineTotals => ({ ...noTotals(), states: { ...noStates(), ...states }, good, rejected })

describe('oeeOf', () => {
  it('matches a shift worked out by hand', () => {
    // 8 hours with a 30 minute break: 450 minutes planned. 47 minutes were lost, so it ran 403.
    // One piece a second at full speed, so 19,271 pieces take 321.18 minutes.
    // Availability 403 / 450 = 89.56%, performance 321.18 / 403 = 79.70%,
    // quality 18,848 / 19,271 = 97.80%. Together 18,848 / 27,000 = 69.81%.
    const oee = oeeOf(
      totals({ running: 403 * 60, down: 30 * 60, setup: 17 * 60, idle: 30 * 60 }, 18_848, 423),
      1,
    )
    expect(oee.planned).toBe(450 * 60)
    expect(oee.availability).toBeCloseTo(0.8956, 4)
    expect(oee.performance).toBeCloseTo(0.797, 4)
    expect(oee.quality).toBeCloseTo(0.978, 4)
    expect(oee.value).toBeCloseTo(0.6981, 4)
  })

  it('uses the speed of the machine', () => {
    // 10 pieces a second for 100 of 200 seconds, at half speed: 50% x 50% x 80%.
    const oee = oeeOf(totals({ running: 100, starved: 60, blocked: 40 }, 400, 100), 10)
    expect(oee.idealSeconds).toBe(50)
    expect([oee.availability, oee.performance, oee.quality]).toEqual([0.5, 0.5, 0.8])
    expect(oee.value).toBeCloseTo(0.2, 10)
  })

  it.each(['starved', 'blocked', 'down', 'setup'] as const)('counts %s as lost time', (state) => {
    expect(oeeOf(totals({ running: 75, [state]: 25 }, 75, 0), 1).availability).toBe(0.75)
  })

  it('has no value without planned time', () => {
    const { availability, performance, quality, value } = oeeOf(totals({ idle: 3600 }, 0, 0), 1)
    expect([availability, performance, quality, value]).toEqual([null, null, null, null])
  })

  it('has no value without output, but still knows the lost time', () => {
    const { availability, value } = oeeOf(totals({ down: 3600 }, 0, 0), 1)
    expect(availability).toBe(0)
    expect(value).toBeNull()
  })

  it('adds hours before dividing, so a slow hour weighs as much as it lasted', () => {
    const sum = addTotals([totals({ running: 3600 }, 3600, 0), totals({ down: 1200 }, 0, 0)])
    expect(oeeOf(sum, 1).value).toBe(0.75)
  })
})
