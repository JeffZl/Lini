import { expect, it } from 'vitest'
import type { MachineSignal } from '@/model/signals'
import type { MachineState } from '@/model/state'
import { createHistory, observeChanges } from './history'
import {
  createMaintenance,
  failuresBetween,
  listServices,
  observeMaintenance,
  reliabilityOf,
} from './maintenance'
import { noTotals } from './oee'
import { testRules, testSignal } from './testRules'

const minute = 60
const hour = 3600

/** Machine "b" goes through these states, one change at a time. */
function play(steps: [at: number, state: MachineState, work: MachineSignal['work']][], end = 60) {
  const rules = testRules()
  const history = createHistory(['a', 'b', 'c'], 0, 'red')
  const book = createMaintenance([0, 50 * hour, 99 * hour])
  let state: MachineState = 'running'
  let work: MachineSignal['work'] = null
  for (let now = 1; now <= end; now++) {
    const step = steps.find(([at]) => at === now)
    if (step) {
      const [, to, next] = step
      const change = { time: now * minute, machineId: 'b', from: state, to, product: 'red' }
      if (to !== state) {
        observeChanges(history, testRules(), [
          { ...change, changeover: false, service: next === 'service' },
        ])
      }
      state = to
      work = next
    }
    observeMaintenance(book, history, rules, testSignal(now, [{}, { state, work }, {}]))
  }
  return { rules, book }
}

it('measures a failure from the breakdown until the end of its repair', () => {
  const { book } = play([
    [10, 'down', null],
    [16, 'down', 'repair'],
    [30, 'running', null],
  ])
  expect(book.works).toMatchObject([{ machineId: 'b', kind: 'repair', end: 30 * minute }])
  const { failures, repairSeconds } = failuresBetween(book, 'b', 0, hour)
  expect(failures).toBe(1)
  expect(repairSeconds / minute).toBe(20)
  // It counts in the hour in which it was solved, and only there.
  expect(failuresBetween(book, 'b', 30 * minute, hour).failures).toBe(0)
  expect(failuresBetween(book, 'a', 0, hour).failures).toBe(0)
})

it('does not call the repair of a working machine a failure', () => {
  const { book } = play([
    [10, 'setup', 'repair'],
    [20, 'running', null],
  ])
  expect(book.works).toHaveLength(1)
  expect(failuresBetween(book, 'b', 0, hour).failures).toBe(0)
})

it('counts running hours, and starts again after preventive work', () => {
  const { rules, book } = play([
    [20, 'setup', 'service'],
    [40, 'running', null],
  ])
  const [first, second, third] = listServices(book, rules)
  // 99 of 100 hours, plus this one.
  expect(first).toMatchObject({ machineId: 'c', left: 0, urgency: 'due' })
  expect(second).toMatchObject({ machineId: 'a', ranFor: hour, urgency: 'later' })
  expect(third?.machineId).toBe('b')
  expect(third?.ranFor).toBe(20 * minute)
})

it('works out MTBF and MTTR like the example done by hand', () => {
  // 120 hours of running with 4 failures that took 2 hours together.
  const totals = { ...noTotals(), failures: 4, repairSeconds: 2 * hour }
  totals.states.running = 120 * hour
  expect(reliabilityOf(totals)).toMatchObject({ mtbf: 30 * hour, mttr: 30 * minute })
  expect(reliabilityOf({ ...totals, failures: 0 })).toMatchObject({ mtbf: null, mttr: null })
})
