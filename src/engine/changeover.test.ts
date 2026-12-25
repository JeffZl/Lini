import { describe, expect, it } from 'vitest'
import { materialBalance } from './balance'
import { prepareLine } from './line'
import { advance, createRun } from './run'
import { testMachine, testTemplate } from './testLine'

const line = prepareLine(
  testTemplate({
    // The second machine needs three pieces at a time, so one or two can be left over.
    machines: [
      testMachine('first', 'raw', 'cut'),
      testMachine('second', 'cut', 'done', {
        takes: [{ material: 'cut', pieces: 3 }],
        speed: { amount: 2, unit: 'piecesPerMinute', pieces: 1, per: 'minute' },
      }),
    ],
    buffers: [{ material: 'cut', capacity: 20, normal: 8, restart: 3 }],
  }),
)
const start = () => createRun(line, { seed: 1, startTime: 0, crew: 'manual' })

/** Asks for a product at a minute. */
const ask = (minute: number, product: string | null) => ({
  onMinute: ({ time }: { time: number }) =>
    time + 1 === minute * 60 ? [{ row: 0, product }] : undefined,
})

describe('changing product', () => {
  it('sets up each machine when the new material reaches it', () => {
    const { run, changes } = advance(line, start(), 3600, ask(10, 'blue'))
    const setups = changes.filter(({ changeover }) => changeover)
    expect(setups.map(({ machineId }) => machineId)).toEqual(['first', 'second'])
    expect(setups.every(({ product, to }) => product === 'blue' && to === 'setup')).toBe(true)
    expect(setups[1]?.time).toBeGreaterThan(setups[0]?.time ?? Infinity)
    expect(run.machines.map(({ product }) => product)).toEqual(['blue', 'blue'])

    const ends = changes.filter(({ from }) => from === 'setup')
    expect(ends[0]?.time).toBe((setups[0]?.time ?? 0) + 120)
  })

  it('counts leftovers as scrap, so every piece is accounted for', () => {
    let scrapped = 0
    for (let minute = 5; minute < 20; minute++) {
      const { run } = advance(line, start(), 3600, ask(minute, 'blue'))
      expect(materialBalance(line, run).exact).toBe(true)
      expect(run.machines[1]?.scrapped[0]).toBeLessThan(3)
      scrapped += run.machines[1]?.scrapped[0] ?? 0
    }
    expect(scrapped).toBeGreaterThan(0)
  })

  it('empties the line and rests when there is nothing more to make', () => {
    const { run } = advance(line, start(), 3600, ask(10, null))
    expect(run.machines.map(({ state }) => state)).toEqual(['idle', 'idle'])
    expect(run.buffers).toEqual([0])

    const later = advance(line, run, 3600, ask(70, 'red')).run
    expect(later.machines.map(({ state }) => state)).toEqual(['running', 'running'])
  })

  it('does nothing when the product stays the same', () => {
    const { changes } = advance(line, start(), 3600, ask(10, 'red'))
    expect(changes.some(({ changeover }) => changeover)).toBe(false)
  })
})
