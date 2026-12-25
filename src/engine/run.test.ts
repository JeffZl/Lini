import { describe, expect, it } from 'vitest'
import type { Command } from '@/model/commands'
import type { LineSignal } from '@/model/signals'
import { materialBalance } from './balance'
import { execute } from './execute'
import { prepareLine, type Line } from './line'
import { advance, createRun, type Run } from './run'
import { overheating, testMachine, testTemplate } from './testLine'

const faulty = prepareLine(
  testTemplate({
    machines: [
      testMachine('first', 'raw', 'cut', overheating),
      testMachine('second', 'cut', 'done'),
    ],
  }),
)

const start = (line: Line, crew: 'automatic' | 'manual' = 'manual') =>
  createRun(line, { seed: 1, startTime: 0, crew })

const after = (line: Line, run: Run, seconds: number) => advance(line, run, seconds).run

const states = (run: Run) => run.machines.map(({ state }) => state)

function order(line: Line, run: Run, command: Command): Run {
  const { run: changed, result } = execute(line, run, command)
  expect(result).toEqual({ ok: true })
  return changed
}

const refusal = (line: Line, run: Run, command: Command) => {
  const { result } = execute(line, run, command)
  return result.ok ? 'done' : result.reason
}

describe('advance', () => {
  it('leaves the given run alone', () => {
    const run = start(faulty)
    const copy = structuredClone(run)
    advance(faulty, run, 100)
    expect(run).toEqual(copy)
  })

  it('makes one item per cycle', () => {
    const run = after(faulty, start(faulty), 601)
    expect(run.machines[0]?.good).toBeGreaterThanOrEqual(58)
    expect(run.machines[0]?.good).toBeLessThanOrEqual(60)
    expect(run.machines[0]?.loaded).toBe(1)
  })

  it('shows monitoring only what sensors could know', () => {
    let seen: LineSignal | undefined
    advance(faulty, start(faulty), 1, {
      onSecond: (signal) => {
        seen = structuredClone(signal)
      },
    })
    expect(Object.keys(seen ?? {}).sort()).toEqual(['buffers', 'machines', 'time'])
    expect(Object.keys(seen?.machines[0] ?? {}).sort()).toEqual([
      'defects',
      'good',
      'product',
      'readings',
      'rejected',
      'speed',
      'state',
      'stationsOut',
      'withoutOperator',
      'work',
    ])
  })
})

describe('operator', () => {
  it('stops and starts a machine', () => {
    let run = after(faulty, start(faulty), 60)
    run = after(faulty, order(faulty, run, { type: 'stop', machineId: 'first' }), 1)
    expect(states(run)).toEqual(['down', 'running'])
    expect(refusal(faulty, run, { type: 'stop', machineId: 'first' })).toBe('alreadyStopped')

    run = after(faulty, order(faulty, run, { type: 'start', machineId: 'first' }), 1)
    expect(states(run)).toEqual(['running', 'running'])
    expect(refusal(faulty, run, { type: 'start', machineId: 'first' })).toBe('notStopped')
  })
})

describe('faults and repairs', () => {
  it('waits for a person when the crew is manual', () => {
    let run = order(faulty, start(faulty), {
      type: 'causeFault',
      machineId: 'first',
      faultId: 'snap',
    })
    run = after(faulty, run, 7200)
    expect(states(run)).toEqual(['down', 'starved'])
    expect(refusal(faulty, run, { type: 'start', machineId: 'first' })).toBe('needsRepair')
    expect(
      refusal(faulty, run, { type: 'causeFault', machineId: 'first', faultId: 'overheat' }),
    ).toBe('alreadyFaulty')

    run = order(faulty, run, { type: 'repair', machineId: 'first' })
    expect(refusal(faulty, run, { type: 'repair', machineId: 'first' })).toBe('repairInProgress')
    expect(states(after(faulty, run, 299))[0]).toBe('down')
    expect(states(after(faulty, run, 301))[0]).toBe('running')
  })

  it('repairs by itself when the crew is automatic', () => {
    const run = order(faulty, start(faulty, 'automatic'), {
      type: 'causeFault',
      machineId: 'first',
      faultId: 'snap',
    })
    expect(states(after(faulty, run, 330))[0]).toBe('down')
    expect(states(after(faulty, run, 430))[0]).toBe('running')
  })

  it('takes a drifting machine out for maintenance before it fails', () => {
    let run = order(faulty, start(faulty), {
      type: 'causeFault',
      machineId: 'first',
      faultId: 'overheat',
    })
    run = after(faulty, run, 120)
    expect(states(run)[0]).toBe('running')
    run = order(faulty, run, { type: 'repair', machineId: 'first' })
    run = after(faulty, run, 10)
    expect(states(run)[0]).toBe('setup')
    run = after(faulty, run, 1200)
    expect(states(run)[0]).toBe('running')
    expect(run.machines[0]?.readings[0]).toBeCloseTo(100, -1)
  })

  it('refuses what makes no sense', () => {
    const run = start(faulty)
    expect(refusal(faulty, run, { type: 'repair', machineId: 'first' })).toBe('nothingToRepair')
    expect(refusal(faulty, run, { type: 'repair', machineId: 'ghost' })).toBe('unknownMachine')
    expect(refusal(faulty, run, { type: 'causeFault', machineId: 'first', faultId: 'ghost' })).toBe(
      'unknownFault',
    )
    expect(refusal(faulty, run, { type: 'cutPower', seconds: 0 })).toBe('invalidDuration')
    expect(refusal(faulty, run, { type: 'delayMaterial', seconds: NaN })).toBe('invalidDuration')
  })
})

describe('power and material', () => {
  it('stops everything until the power returns', () => {
    const run = order(faulty, start(faulty), { type: 'cutPower', seconds: 60 })
    expect(refusal(faulty, run, { type: 'cutPower', seconds: 60 })).toBe('powerAlreadyOut')
    expect(states(after(faulty, run, 60))).toEqual(['down', 'down'])
    expect(states(after(faulty, run, 61))).toEqual(['running', 'running'])
  })

  it('starves the first machine until material arrives', () => {
    const run = order(faulty, start(faulty), { type: 'delayMaterial', seconds: 60 })
    expect(refusal(faulty, run, { type: 'delayMaterial', seconds: 60 })).toBe(
      'materialAlreadyDelayed',
    )
    expect(states(after(faulty, run, 30))).toEqual(['starved', 'running'])
    expect(states(after(faulty, run, 61))).toEqual(['running', 'running'])
  })
})

it('keeps a finished item inside a blocked machine', () => {
  let run = order(faulty, start(faulty), { type: 'stop', machineId: 'second' })
  run = after(faulty, run, 1800)
  expect(states(run)).toEqual(['blocked', 'down'])
  expect(run.buffers).toEqual([20])
  expect(run.machines[0]?.loaded).toBe(1)
  expect(materialBalance(faulty, run).exact).toBe(true)
})

it('notices when a piece goes missing', () => {
  const run = after(faulty, start(faulty), 600)
  run.buffers[0] = (run.buffers[0] ?? 0) - 1
  expect(materialBalance(faulty, run).exact).toBe(false)
})

it('breaks worn machines down more often than new ones', () => {
  const breakdowns = (wearHours: number) => {
    const line = prepareLine(
      testTemplate({
        machines: [
          testMachine('first', 'raw', 'cut', {
            wearHours,
            faults: [
              { id: 'snap', name: 'snap', kind: 'sudden', everyHours: 10, repairMinutes: [5, 5] },
            ],
          }),
          testMachine('second', 'cut', 'done'),
        ],
      }),
    )
    let count = 0
    for (let seed = 0; seed < 5; seed++) {
      const run = createRun(line, { seed, startTime: 0, crew: 'automatic' })
      const { changes } = advance(line, run, 200 * 3600)
      count += changes.filter(({ to }) => to === 'down').length
    }
    return count
  }
  expect(breakdowns(5)).toBeGreaterThan(breakdowns(1e6) * 1.5)
  // Two thousand simulated hours take a few seconds, and longer on a busy computer.
}, 20_000)

it('skips a night in exactly the same way as simulating it', () => {
  const open = prepareLine({
    ...testTemplate({
      machines: [
        testMachine('first', 'raw', 'cut', overheating),
        testMachine('second', 'cut', 'done'),
      ],
    }),
    shifts: [{ name: 'day', start: 0, minutes: 600, breaks: [] }],
  })
  const seconds = 60 * 3600 + 17
  const begin = order(open, start(open, 'automatic'), {
    type: 'causeFault',
    machineId: 'first',
    faultId: overheating.faults?.[0]?.id ?? '',
  })
  const skipped = advance(open, begin, seconds)
  // Watching every second turns the shortcut off.
  const simulated = advance(open, begin, seconds, { onSecond: () => undefined })
  expect(skipped).toEqual(simulated)
  expect(skipped.breakdowns.length).toBeGreaterThan(0)
})
