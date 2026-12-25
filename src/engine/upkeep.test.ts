import { expect, it } from 'vitest'
import type { Command } from '@/model/commands'
import { materialBalance } from './balance'
import { execute } from './execute'
import { at, prepareLine } from './line'
import { advance, createRun, type Run } from './run'
import { overheating, testMachine, testTemplate } from './testLine'

const line = prepareLine(
  testTemplate({
    machines: [
      testMachine('first', 'raw', 'cut', { ...overheating, rejectShare: 0.04 }),
      testMachine('second', 'cut', 'done'),
    ],
  }),
)
const begin = () => createRun(line, { seed: 1, startTime: 0, crew: 'manual' })
const first = (run: Run) => at(run.machines, 0)

function order(run: Run, command: Command) {
  const done = execute(line, run, command)
  expect(done.result).toEqual({ ok: true })
  return done.run
}

it('gives every reject a reason, in the usual mix on a good day', () => {
  const { rejected, defects } = first(advance(line, begin(), 100 * 3600).run)
  expect(defects.reduce((sum, pieces) => sum + pieces, 0)).toBe(rejected)
  expect(at(defects, 0) / rejected).toBeCloseTo(0.75, 1)
})

it('blames the defect that a developing problem causes', () => {
  const run = order(begin(), { type: 'causeFault', machineId: 'first', faultId: 'overheat' })
  const { rejected, defects } = first(advance(line, run, 3600).run)
  expect(rejected).toBeGreaterThan(5)
  expect(at(defects, 1) / rejected).toBeGreaterThan(0.6)
})

it('takes rejects found by hand out of the buffer, without losing a piece', () => {
  const before = advance(line, begin(), 3600).run
  const reject = (pieces: number, defectId = 'firstBent'): Command => ({
    type: 'reject',
    machineId: 'first',
    defectId,
    pieces,
  })
  const run = order(before, reject(3))
  expect(run.buffers[0]).toBe(at(before.buffers, 0) - 3)
  expect(first(run).good).toBe(first(before).good - 3)
  expect(at(first(run).defects, 0)).toBe(at(first(before).defects, 0) + 3)
  expect(materialBalance(line, run).exact).toBe(true)

  const refusal = (command: Command) => execute(line, before, command).result
  expect(refusal(reject(0))).toMatchObject({ reason: 'invalidPieces' })
  expect(refusal(reject(1.5))).toMatchObject({ reason: 'invalidPieces' })
  expect(refusal(reject(1000))).toMatchObject({ reason: 'notEnoughPieces' })
  expect(refusal(reject(1, 'secondBent'))).toMatchObject({ reason: 'unknownDefect' })
  // What the last machine made has left the line.
  expect(refusal({ ...reject(1, 'secondBent'), machineId: 'second' } as Command)).toMatchObject({
    reason: 'notEnoughPieces',
  })
})

it('stops for preventive work, and is as good as new afterwards', () => {
  let run = advance(line, begin(), 3600).run
  run = order(run, { type: 'causeFault', machineId: 'first', faultId: 'overheat' })
  run = order(run, { type: 'maintain', machineId: 'first' })
  expect(execute(line, run, { type: 'maintain', machineId: 'first' }).result).toMatchObject({
    reason: 'repairInProgress',
  })
  const during = advance(line, run, 300)
  expect(first(during.run).state).toBe('setup')
  expect(during.changes[0]).toMatchObject({ to: 'setup', service: true, changeover: false })
  const after = first(advance(line, during.run, 600).run)
  expect(after.state).toBe('running')
  expect(after.wear).toBeLessThan(600)
  // It also found the problem that was developing.
  expect(after.faults.every(({ active }) => !active)).toBe(true)
})

it('leaves a broken machine to a repair', () => {
  const run = order(begin(), { type: 'causeFault', machineId: 'first', faultId: 'snap' })
  expect(execute(line, run, { type: 'maintain', machineId: 'first' }).result).toMatchObject({
    reason: 'needsRepair',
  })
})
