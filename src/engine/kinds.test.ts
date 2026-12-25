import { describe, expect, it } from 'vitest'
import { materialBalance } from './balance'
import { execute } from './execute'
import { at, prepareLine, type Line } from './line'
import { advance, createRun, type Run } from './run'
import type { Template } from './template'
import { testMachine, testTemplate } from './testLine'

const perMinute = (amount: number) => ({
  amount,
  unit: 'x',
  pieces: 1,
  per: 'minute' as const,
})
const start = (line: Line) => createRun(line, { seed: 1, startTime: 0, crew: 'manual' })
const after = (line: Line, seconds: number, run: Run = start(line)) =>
  advance(line, run, seconds).run

describe('batch', () => {
  const line = prepareLine(
    testTemplate({
      machines: [
        testMachine('first', 'raw', 'cut', {
          kind: 'batch',
          takes: [{ material: 'raw', pieces: 10 }],
          makes: { material: 'cut', pieces: 10 },
          speed: perMinute(10),
          rejectShare: 0,
        }),
        testMachine('second', 'cut', 'done', { speed: perMinute(9) }),
      ],
      buffers: [{ material: 'cut', capacity: 60, normal: 30, restart: 11 }],
    }),
  )

  it('delivers everything at once, after a fixed time', () => {
    const levels: number[] = []
    advance(line, start(line), 600, { onSecond: ({ buffers }) => levels.push(at(buffers, 0)) })
    const jumps = levels.flatMap((level, index) => {
      const change = level - (levels[index - 1] ?? 30)
      return change > 1 ? [change] : []
    })
    expect(jumps.length).toBeGreaterThan(5)
    expect(jumps.every((jump) => jump >= 9)).toBe(true)
    expect(materialBalance(line, after(line, 600)).exact).toBe(true)
  })
})

describe('inspection', () => {
  const template = testTemplate({
    machines: [
      testMachine('first', 'raw', 'cut', {
        speed: perMinute(20),
        rejectShare: 0,
        readings: [
          {
            id: 'heat',
            name: 'x',
            unit: 'x',
            digits: 0,
            normal: 10,
            scatter: 0,
            atRest: 10,
            settleMinutes: 1,
            warnHigh: 100,
            high: 1000,
          },
        ],
        faults: [
          {
            id: 'hot',
            name: 'x',
            kind: 'drift',
            reading: 'heat',
            towards: 'high',
            perMinute: 10,
            defect: 'hidden',
            rejectsAtLimit: 0.5,
            everyHours: 1e6,
            repairMinutes: [1, 1],
          },
        ],
      }),
      testMachine('second', 'cut', 'done', {
        kind: 'inspection',
        speed: perMinute(20),
        rejectShare: 0,
        defects: [
          { id: 'seen', name: 'x', weight: 1 },
          { id: 'hidden', name: 'x', weight: 1 },
        ],
      }),
    ],
    buffers: [{ material: 'cut', capacity: 100, normal: 40, restart: 5 }],
  })
  const line = prepareLine(template)

  it('finds the mistakes of an earlier machine, and names them', () => {
    let run = start(line)
    run = execute(line, run, { type: 'causeFault', machineId: 'first', faultId: 'hot' }).run
    run = after(line, 1200, run)
    const [first, second] = run.machines
    expect(first?.rejected).toBe(0)
    expect(second?.rejected).toBeGreaterThan(5)
    expect(second?.defects[1]).toBe(second?.rejected)
    expect(materialBalance(line, run).exact).toBe(true)
  })

  it('needs an inspection after the machine for a mistake it cannot see itself', () => {
    const machines = template.machines.map((machine) => ({ ...machine, kind: 'discrete' as const }))
    expect(() => prepareLine({ ...template, machines })).toThrow(/inspection after it/)
  })
})

describe('parallel stations', () => {
  const line = prepareLine(
    testTemplate({
      machines: [
        testMachine('first', 'raw', 'cut', {
          stations: 4,
          speed: perMinute(20),
          rejectShare: 0,
          faults: [
            {
              id: 'needle',
              name: 'x',
              kind: 'sudden',
              stops: 'station',
              everyHours: 1e6,
              repairMinutes: [5, 5],
            },
          ],
        }),
        testMachine('second', 'cut', 'done', { speed: perMinute(1) }),
      ],
      buffers: [{ material: 'cut', capacity: 10_000, normal: 100, restart: 5 }],
    }),
  )
  const breakOne = (run: Run) =>
    execute(line, run, { type: 'causeFault', machineId: 'first', faultId: 'needle' }).run
  const madeIn = (run: Run) => at(after(line, 600, run).machines, 0).good - at(run.machines, 0).good

  it('loses the share of each station that stands still, and stops with the last one', () => {
    let run = after(line, 60)
    const whole = madeIn(run)
    run = breakOne(run)
    expect(madeIn(run) / whole).toBeCloseTo(0.75, 1)
    for (let count = 0; count < 3; count++) run = breakOne(run)
    expect(after(line, 1, run).machines[0]?.state).toBe('down')
    expect(
      execute(line, run, { type: 'causeFault', machineId: 'first', faultId: 'needle' }).result,
    ).toEqual({ ok: false, reason: 'alreadyFaulty' })
  })

  it('works on all of them at once, and knows whether an operator is missing', () => {
    const run = breakOne(breakOne(after(line, 60)))
    expect(execute(line, run, { type: 'staff', machineId: 'first' }).result).toEqual({
      ok: false,
      reason: 'nobodyMissing',
    })
    const repaired = execute(line, run, { type: 'repair', machineId: 'first' })
    expect(repaired.result.ok).toBe(true)
    expect(after(line, 299, repaired.run).machines[0]?.out).toHaveLength(2)
    expect(after(line, 301, repaired.run).machines[0]?.out).toEqual([])
  })
})

describe('assembly', () => {
  const material = (id: string) => ({ id, name: id, unit: 'x', pieces: 1 })
  const template: Template = testTemplate({
    materials: ['wood', 'bar', 'tops', 'legs', 'tables'].map(material),
    machines: [
      testMachine('tops', 'wood', 'tops', { speed: perMinute(12) }),
      testMachine('legs', 'bar', 'legs', { speed: perMinute(50) }),
      testMachine('join', 'tops', 'tables', {
        kind: 'assembly',
        takes: [
          { material: 'tops', pieces: 1 },
          { material: 'legs', pieces: 4 },
        ],
        speed: perMinute(10),
      }),
    ],
    buffers: [
      { material: 'tops', capacity: 20, normal: 8, restart: 2 },
      { material: 'legs', capacity: 80, normal: 32, restart: 8 },
    ],
    bottleneck: 'join',
  })
  const line = prepareLine(template)

  it('needs every part, so one branch makes the other wait', () => {
    let run = after(line, 600)
    expect(run.machines.map(({ state }) => state)).toEqual(['running', 'running', 'running'])
    run = execute(line, run, { type: 'stop', machineId: 'legs' }).run
    run = after(line, 1800, run)
    expect(run.machines.map(({ state }) => state)).toEqual(['blocked', 'down', 'starved'])
    expect(materialBalance(line, run).exact).toBe(true)
  })

  it('waits with a new product until it has arrived from both branches', () => {
    let time = 0
    const products: (string | null)[][] = []
    const { run } = advance(line, start(line), 7200, {
      onMinute: ({ machines }) => {
        products.push(machines.map(({ product }) => product))
        time++
        if (time === 10) return [{ row: 0, product: 'blue' }]
        if (time === 30) return [{ row: 1, product: 'blue' }]
        return undefined
      },
    })
    const changedAt = (row: number) => products.findIndex((now) => now[row] === 'blue')
    expect(changedAt(0)).toBeLessThan(changedAt(1))
    expect(changedAt(2)).toBeGreaterThanOrEqual(changedAt(1))
    expect(run.machines.map(({ product }) => product)).toEqual(['blue', 'blue', 'blue'])
    expect(materialBalance(line, run).exact).toBe(true)
  })

  it('refuses a line that is not joined into one', () => {
    const loose = template.machines.map((machine) =>
      machine.id === 'join'
        ? { ...machine, kind: 'discrete' as const, takes: machine.takes.slice(0, 1) }
        : machine,
    )
    expect(() => prepareLine({ ...template, machines: loose })).toThrow(/Exactly one machine/)
    const [tops, legs, join] = template.machines
    expect(() => prepareLine({ ...template, machines: [join, tops, legs] })).toThrow(/come before/)
  })
})

it('loses nothing when a very fast machine finishes an item that has nowhere to go', () => {
  const material = (id: string) => ({ id, name: id, unit: 'x', pieces: 1 })
  // The middle one is quick enough to take an item and finish it within one second.
  const line = prepareLine(
    testTemplate({
      materials: ['raw', 'cut', 'bent', 'done'].map(material),
      machines: [
        testMachine('first', 'raw', 'cut', { speed: perMinute(20) }),
        testMachine('middle', 'cut', 'bent', { speed: perMinute(600) }),
        testMachine('last', 'bent', 'done', { speed: perMinute(20) }),
      ],
      buffers: [
        { material: 'cut', capacity: 20, normal: 8, restart: 2 },
        { material: 'bent', capacity: 20, normal: 8, restart: 2 },
      ],
      bottleneck: 'first',
    }),
  )
  let run = execute(line, start(line), { type: 'stop', machineId: 'last' }).run
  for (let second = 0; second < 600; second++) {
    run = after(line, 1, run)
    expect(materialBalance(line, run).exact, `second ${second}`).toBe(true)
  }
  expect(run.machines[1]?.state).toBe('blocked')
})
