import type { MachineTotals, Oee } from '@/model/report'
import { machineStates, type MachineState } from '@/model/state'

export const noStates = () =>
  Object.fromEntries(machineStates.map((state) => [state, 0])) as Record<MachineState, number>

export const noTotals = (): MachineTotals => ({ states: noStates(), good: 0, rejected: 0 })

export function addTotals(all: readonly MachineTotals[]): MachineTotals {
  const sum = noTotals()
  for (const { states, good, rejected } of all) {
    for (const state of machineStates) sum.states[state] += states[state]
    sum.good += good
    sum.rejected += rejected
  }
  return sum
}

/**
 * Availability = running time / planned time
 * Performance  = total output x ideal cycle time / running time
 * Quality      = good output / total output
 * OEE          = the three multiplied
 *
 * Idle time was not planned, so it does not count. Waiting, setup and faults all do.
 */
export function oeeOf({ states, good, rejected }: MachineTotals, fullSpeed: number): Oee {
  const planned = machineStates.reduce(
    (sum, state) => (state === 'idle' ? sum : sum + states[state]),
    0,
  )
  const total = good + rejected
  const idealSeconds = total / fullSpeed
  const availability = share(states.running, planned)
  const performance = total > 0 ? share(idealSeconds, states.running) : null
  const quality = share(good, total)
  return {
    planned,
    states,
    total,
    good,
    idealSeconds,
    availability,
    performance,
    quality,
    value:
      availability === null || performance === null || quality === null
        ? null
        : availability * performance * quality,
  }
}

const share = (part: number, whole: number) => (whole > 0 ? part / whole : null)
