import { newFault } from './faults'
import { at, type Line, type LineMachine } from './line'
import { between } from './random'
import type { MachineRun } from './run'

export type Crew = 'automatic' | 'manual'

/** The automatic crew works at night, so it picks machines that will not last another day. */
const serviceEarly = 0.9

export function tickRepair(
  line: Line,
  crew: Crew,
  planned: boolean,
  machine: LineMachine,
  own: MachineRun,
) {
  if (own.repairLeft > 0) {
    own.repairLeft--
    if (own.repairLeft > 0) return
    if (own.work === 'service') finishService(machine, own)
    else finishRepair(machine, own)
    own.work = null
    return
  }
  if (crew === 'manual') return
  if (own.brokenBy < 0) {
    if (!planned && crewWillService(machine, own)) startService(machine, own)
    return
  }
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
  const { kind, template } = at(machine.faults, faultToRepair(own))
  own.crewWait = 0
  own.work = kind === 'supply' ? 'refill' : 'repair'
  own.repairLeft = seconds(own, template.repairMinutes)
}

export const crewWillService = (machine: LineMachine, own: MachineRun) =>
  own.wear >= machine.service.every * serviceEarly

export function startService(machine: LineMachine, own: MachineRun) {
  own.work = 'service'
  own.repairLeft = machine.service.lasts
}

/** Everything is checked, so a problem that was developing is found as well. */
function finishService(machine: LineMachine, own: MachineRun) {
  own.wear = 0
  machine.faults.forEach((fault, index) => {
    if (at(own.faults, index).active) own.faults[index] = newFault(fault, own.luck.faults)
  })
}

/** Only the broken part is replaced. The rest of the machine stays as worn as it was. */
function finishRepair(machine: LineMachine, own: MachineRun) {
  const repaired = faultToRepair(own)
  const refill = at(machine.faults, repaired).kind === 'supply'
  machine.faults.forEach((fault, index) => {
    // A refill fixes nothing else. A real repair also corrects any drift.
    const fixed = index === repaired || (!refill && at(own.faults, index).active)
    if (fixed) own.faults[index] = newFault(fault, own.luck.faults)
  })
  own.brokenBy = -1
}

const seconds = (own: MachineRun, range: readonly [number, number]) =>
  Math.max(1, Math.round(between(own.luck.repairs, range) * 60))
