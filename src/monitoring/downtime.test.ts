import { describe, expect, it } from 'vitest'
import type { StateChange } from '@/model/signals'
import type { MachineState } from '@/model/state'
import { listDowntime, totalByReason } from './downtime'
import { createHistory, observeChanges } from './history'
import { testRules } from './testRules'

type Step = [minute: number, machine: string, state: MachineState, changeover?: string]

function record(...steps: Step[]) {
  const history = createHistory(['a', 'b', 'c'], 0, 'red')
  const all: Step[] = [[0, 'a', 'running'], [0, 'b', 'running'], [0, 'c', 'running'], ...steps]
  observeChanges(
    history,
    testRules(),
    all.map(([minute, machineId, to, product]): StateChange => ({
      time: minute * 60,
      machineId,
      from: 'running',
      to,
      product: product ?? 'red',
      changeover: product !== undefined,
      service: false,
    })),
  )
  return history
}

describe('downtime', () => {
  it('costs the good units that the bottleneck could not make', () => {
    // b stands for 30 minutes and blocks the bottleneck a for the last 10 of them.
    const history = record(
      [10, 'b', 'down'],
      [30, 'a', 'blocked'],
      [40, 'b', 'running'],
      [40, 'a', 'running'],
    )
    const [stop] = listDowntime(history, {}, testRules(), 7200)
    expect(stop).toMatchObject({
      machineId: 'b',
      seconds: 1800,
      affected: [{ machineId: 'a', seconds: 600 }],
      // 600 seconds at one unit a second, at 10 rupiah each.
      lostUnits: 600,
      cost: 6000,
      reasonId: null,
    })
  })

  it('costs nothing when the bottleneck never had to stop', () => {
    const history = record([10, 'c', 'down'], [20, 'c', 'running'])
    expect(listDowntime(history, {}, testRules(), 7200)[0]).toMatchObject({ seconds: 600, cost: 0 })
  })

  it('counts waiting for repair and the repair itself as one stop', () => {
    const history = record([10, 'a', 'down'], [15, 'a', 'setup'], [25, 'a', 'running'])
    const stops = listDowntime(history, {}, testRules(), 7200)
    expect(stops).toMatchObject([{ machineId: 'a', state: 'down', seconds: 900, planned: false }])
  })

  it('leaves out breaks, and stops of less than a minute', () => {
    const history = record(
      [10, 'a', 'down'],
      [20, 'a', 'idle'],
      [50, 'a', 'down'],
      [55, 'a', 'running'],
      [90, 'b', 'down'],
      [90.5, 'b', 'running'],
    )
    expect(listDowntime(history, {}, testRules(), 7200)).toMatchObject([
      { machineId: 'a', seconds: 900 },
    ])
  })

  it('groups a product change that moves down the line, and explains it by itself', () => {
    const history = record(
      [10, 'a', 'setup', 'blue'],
      [12, 'a', 'running'],
      [20, 'b', 'setup', 'blue'],
      [22, 'b', 'running'],
      [30, 'c', 'setup', 'blue'],
      [32, 'c', 'running'],
    )
    const stops = listDowntime(history, {}, testRules(), 7200)
    expect(stops).toMatchObject([{ machineId: 'a', planned: true, reasonId: 'productChange' }])
    expect(stops[0]?.affected.map(({ machineId }) => machineId)).toEqual(['b', 'c'])
  })

  it('adds up lost time by reason, the largest first', () => {
    const history = record(
      [10, 'a', 'down'],
      [15, 'a', 'running'],
      [70, 'b', 'down'],
      [90, 'b', 'running'],
      [150, 'a', 'down'],
      [160, 'a', 'running'],
    )
    const reasons = { 'a-600': 'aJam', 'a-9000': 'aJam' }
    const totals = totalByReason(listDowntime(history, reasons, testRules(), 12_000))
    expect(totals.map(({ reasonId, seconds, stops }) => [reasonId, seconds, stops])).toEqual([
      [null, 1200, 1],
      ['aJam', 900, 2],
    ])
  })
})
