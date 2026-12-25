import { describe, expect, it } from 'vitest'
import type { MachineSignal, StateChange } from '@/model/signals'
import type { MachineState } from '@/model/state'
import { createAlarmBook, observeAlarms } from './alarms'
import { createHistory, observeChanges } from './history'
import { testRules, testSignal } from './testRules'

const rules = testRules()
const ids = rules.machines.map(({ id }) => id)

/** Plays minute by minute. `at` gives what differs from a healthy line in that minute. */
function play(
  minutes: number,
  at: (minute: number) => Record<string, Partial<MachineSignal> | undefined>,
) {
  const book = createAlarmBook(rules)
  const history = createHistory(ids, 0, 'red')
  const now: Record<string, MachineState> = {}
  for (let minute = 1; minute <= minutes; minute++) {
    const special = at(minute)
    const machines = ids.map((id) => special[id] ?? {})
    observeChanges(
      history,
      testRules(),
      ids.flatMap((machineId, row): StateChange[] => {
        const to = machines[row]?.state ?? 'running'
        const from = now[machineId] ?? 'idle'
        now[machineId] = to
        const time = (minute - 1) * 60
        return from === to
          ? []
          : [{ time, machineId, from, to, product: 'red', changeover: false, service: false }]
      }),
    )
    observeAlarms(book, history, rules, testSignal(minute, machines))
  }
  return book.alarms
}

describe('alarms', () => {
  it('waits until a reading has been too high for long enough', () => {
    expect(play(10, (minute) => (minute === 5 ? { a: { readings: [115] } } : {}))).toEqual([])
    const alarms = play(6, (minute) => (minute >= 5 ? { a: { readings: [110 + minute] } } : {}))
    expect(alarms).toMatchObject([
      { machineId: 'a', level: 'warning', state: 'active', openedAt: 360 },
    ])
    expect(alarms[0]?.symptoms).toEqual([
      { kind: 'reading', readingId: 'heat', value: 116, limit: 110 },
    ])
  })

  it('keeps one alarm from the first warning to the breakdown', () => {
    const alarms = play(20, (minute) => {
      if (minute >= 10)
        return { a: { state: 'down' }, ...(minute > 13 && { b: { state: 'starved' } }) }
      return minute >= 5 ? { a: { readings: [115] } } : {}
    })
    expect(alarms).toHaveLength(1)
    expect(alarms[0]).toMatchObject({ level: 'critical', chainId: 'a-540' })
    expect(alarms[0]?.symptoms.map(({ kind }) => kind)).toEqual(['reading', 'stopped'])
  })

  it('warns about too many rejects', () => {
    const alarms = play(12, (minute) => ({ b: { good: minute * 90, rejected: minute * 10 } }))
    expect(alarms).toMatchObject([{ machineId: 'b', level: 'warning' }])
    expect(alarms[0]?.symptoms).toEqual([{ kind: 'rejects', share: 0.1 }])
  })

  it('ends only after everything stayed normal for a while', () => {
    const stopped = (from: number, to: number) => (minute: number) =>
      minute >= from && minute <= to ? { a: { state: 'down' as const } } : {}
    expect(play(12, stopped(5, 10))[0]).toMatchObject({ state: 'active', resolvedAt: null })
    expect(play(13, stopped(5, 10))[0]).toMatchObject({ state: 'resolved', resolvedAt: 780 })
  })

  it('raises one alarm for the line when everything stops at once', () => {
    const down = { state: 'down' as const }
    const alarms = play(20, (minute) => (minute >= 5 ? { a: down, b: down, c: down } : {}))
    expect(alarms).toMatchObject([{ machineId: null, level: 'critical' }])
  })

  it('stays quiet about a machine that only waits for another', () => {
    const alarms = play(20, (minute) =>
      minute >= 5 ? { a: { state: 'down' }, b: { state: 'starved' }, c: { state: 'starved' } } : {},
    )
    expect(alarms.map(({ machineId }) => machineId)).toEqual(['a'])
  })
})
