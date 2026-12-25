import { describe, expect, it } from 'vitest'
import type { StateChange } from '@/model/signals'
import type { MachineState } from '@/model/state'
import { createHistory, historySince, observeChanges, type StopHistory } from './history'

const ids = ['a', 'b', 'c', 'd']
const minute = 60

/** Written as [minute, machine, new state]. */
function watch(...steps: [number, string, MachineState][]): StopHistory {
  const monitor = createHistory(ids, 0, 'p')
  const now: Record<string, MachineState> = { a: 'idle', b: 'idle', c: 'idle', d: 'idle' }
  const change = ([at, machineId, to]: (typeof steps)[number]): StateChange => {
    const from = now[machineId] ?? 'idle'
    now[machineId] = to
    return {
      time: at * minute,
      machineId,
      from,
      to,
      product: 'p',
      changeover: false,
      service: false,
    }
  }
  observeChanges(
    monitor,
    ids.map((id) => change([0, id, 'running'])),
  )
  observeChanges(monitor, steps.map(change))
  return monitor
}

/** Each stop as "machine state <- machine that caused it". */
function causes(monitor: StopHistory) {
  const all = monitor.machines.flatMap(({ machineId, segments }) =>
    segments.map((segment) => ({ machineId, ...segment })),
  )
  return all
    .filter(({ chainId }) => chainId)
    .sort((x, y) => x.start - y.start)
    .map(({ machineId, state, chainId }) => {
      const causeId = monitor.chains.find(({ id }) => id === chainId)?.causeId
      return `${machineId} ${state} <- ${all.find(({ id }) => id === causeId)?.machineId ?? 'line'}`
    })
}

describe('grouping stops by cause', () => {
  it('follows a breakdown in both directions', () => {
    const monitor = watch(
      [10, 'c', 'down'],
      [15, 'd', 'starved'],
      [19, 'b', 'blocked'],
      [35, 'a', 'blocked'],
    )
    expect(monitor.chains).toHaveLength(1)
    expect(causes(monitor)).toEqual([
      'c down <- c',
      'd starved <- c',
      'b blocked <- c',
      'a blocked <- c',
    ])
  })

  it('still finds the cause after it has been repaired', () => {
    const monitor = watch([10, 'a', 'down'], [18, 'a', 'running'], [20, 'b', 'starved'])
    expect(causes(monitor)).toEqual(['a down <- a', 'b starved <- a'])
  })

  it('looks past a machine that kept running', () => {
    const monitor = watch([10, 'a', 'down'], [22, 'c', 'starved'])
    expect(causes(monitor)).toEqual(['a down <- a', 'c starved <- a'])
  })

  it('does not blame a stop from long ago', () => {
    const monitor = watch([10, 'a', 'down'], [20, 'a', 'running'], [200, 'b', 'starved'])
    expect(causes(monitor)).toEqual(['a down <- a', 'b starved <- b'])
  })

  it('keeps two problems apart', () => {
    const monitor = watch(
      [10, 'a', 'down'],
      [12, 'd', 'down'],
      [17, 'b', 'starved'],
      [20, 'c', 'blocked'],
    )
    expect(monitor.chains).toHaveLength(2)
    expect(causes(monitor)).toEqual([
      'a down <- a',
      'd down <- d',
      'b starved <- a',
      'c blocked <- d',
    ])
  })

  it('treats the whole line stopping at once as one problem without a guilty machine', () => {
    const monitor = watch(
      [10, 'd', 'down'],
      [10, 'c', 'down'],
      [10, 'b', 'down'],
      [10, 'a', 'down'],
    )
    expect(monitor.chains).toEqual([{ id: 'line-600', causeId: null }])
  })

  it('keeps one problem together across a break', () => {
    const monitor = watch(
      [10, 'a', 'down'],
      [20, 'b', 'starved'],
      [30, 'b', 'idle'],
      [30, 'a', 'idle'],
      [60, 'b', 'starved'],
      [60, 'a', 'down'],
    )
    expect(monitor.chains).toHaveLength(1)
  })

  it('names a first machine without material as its own cause', () => {
    const monitor = watch([10, 'a', 'starved'], [20, 'b', 'starved'])
    expect(causes(monitor)).toEqual(['a starved <- a', 'b starved <- a'])
  })
})

it('keeps segments without gaps and forgets what is older than a week', () => {
  const monitor = watch(
    [10, 'a', 'down'],
    [20, 'a', 'running'],
    [12_000, 'a', 'down'],
    [12_010, 'a', 'running'],
  )
  const own = monitor.machines[0]?.segments ?? []
  own.slice(1).forEach((segment, index) => expect(segment.start).toBe(own[index]?.end))
  expect(monitor.chains).toEqual([{ id: 'a-720000', causeId: 'a-720000' }])
})

it('shows only the history since a moment', () => {
  const monitor = watch([10, 'a', 'down'], [20, 'a', 'running'], [30, 'c', 'down'])
  const { machines, chains } = historySince(monitor, 25 * minute)
  expect(machines[0]?.segments.map(({ state }) => state)).toEqual(['running'])
  expect(chains).toEqual([{ id: 'c-1800', causeId: 'c-1800' }])
})
