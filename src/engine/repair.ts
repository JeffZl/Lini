import { newFault } from './faults'
import { at, type Line, type LineMachine } from './line'
import { between } from './random'
import type { MachineRun } from './run'

export type Crew = 'automatic' | 'manual'

/** A repair replaces worn parts, but does not make the whole machine new. */
const wearAfterRepair = 0.5

export function tickRepair(line: Line, crew: Crew, machine: LineMachine, own: MachineRun) {
  if (own.repairLeft > 0) {
    own.repairLeft--
    if (own.repairLeft === 0) finishRepair(machine, own)
    return
  }
  if (crew === 'manual' || own.brokenBy < 0) return
  if (own.crewWait === 0) {
    own.crewWait = seconds(own, line.template.crewResponseMinutes)
  }
  own.crewWait--
  if (own.crewWait === 0) startRepair(machine, own)
}

/** The fault a technician would find: what stopped the machine, or else a drift. */
export function faultToRepair(own: MachineRun): number {
  return own.brokenBy >= 0 ? own.brokenBy : own.faults.findIndex(({ active }) => active)
}

export function startRepair(machine: LineMachine, own: MachineRun) {
  const { template } = at(machine.faults, faultToRepair(own))
  own.crewWait = 0
  own.repairLeft = seconds(own, template.repairMinutes)
}

function finishRepair(machine: LineMachine, own: MachineRun) {
  const repaired = faultToRepair(own)
  const refill = at(machine.faults, repaired).kind === 'supply'
  machine.faults.forEach((fault, index) => {
    // A refill fixes nothing else. A real repair also corrects any drift.
    const fixed = index === repaired || (!refill && at(own.faults, index).active)
    if (fixed) own.faults[index] = newFault(fault, own.luck.faults)
  })
  if (!refill) own.wear *= wearAfterRepair
  own.brokenBy = -1
}

const seconds = (own: MachineRun, range: readonly [number, number]) =>
  Math.max(1, Math.round(between(own.luck.repairs, range) * 60))
