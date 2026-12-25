import type { MachineTotals, Oee } from '@/model/report'
import { machineStates, type MachineState } from '@/model/state'

export const noStates = () =>
  Object.fromEntries(machineStates.map((state) => [state, 0])) as Record<MachineState, number>

export const noTotals = (): MachineTotals => ({
  states: noStates(),
  good: 0,
  rejected: 0,
  defects: [],
  failures: 0,
  repairSeconds: 0,
})

export function addTotals(all: readonly MachineTotals[]): MachineTotals {
  const sum = noTotals()
  for (const own of all) {
    for (const state of machineStates) sum.states[state] += own.states[state]
    sum.good += own.good
    sum.rejected += own.rejected
    own.defects.forEach((pieces, defect) => {
      sum.defects[defect] = (sum.defects[defect] ?? 0) + pieces
    })
    sum.failures += own.failures
    sum.repairSeconds += own.repairSeconds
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
export function oeeOf(
  { states, good, rejected }: Pick<MachineTotals, 'states' | 'good' | 'rejected'>,
  fullSpeed: number,
): Oee {
  const planned = machineStates.reduce(
    (sum, state) => (state === 'idle' ? sum : sum + states[state]),
    0,
  )
  const total = good + rejected
  const idealSeconds = total / fullSpeed
  const availability = share(states.running, planned)
  const performance = total > 0 ? share(idealSeconds, states.running) : null
  // Pieces from an earlier shift may be taken out in this one.
  const quality = share(Math.max(0, good), total)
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
