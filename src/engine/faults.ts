import { at, type LineFault, type LineMachine } from './line'
import { next, waitingTime, type Stream } from './random'
import type { MachineRun } from './run'

export interface FaultRun {
  /**
   * Until it begins: running seconds for a drift or sudden fault, which count
   * down faster on a worn machine, or pieces of output for a supply.
   */
  left: number
  /** A drift that has begun but has not stopped the machine yet. */
  active: boolean
  /** How far the reading has moved. */
  drift: number
  /** Caused by the visitor, who should not have to wait an hour to see it. */
  hurried: boolean
}

const hurriedFactor = 4

/** A worn machine breaks down up to this many times as often as a new one. */
const wornFactor = 3

export const newFaults = (machine: LineMachine, luck: Stream): FaultRun[] =>
  machine.faults.map((fault) => newFault(fault, luck))

export function newFault(fault: LineFault, luck: Stream): FaultRun {
  const left = fault.kind === 'supply' ? fault.lasts : waitingTime(luck, fault.averageSeconds)
  return { left, active: false, drift: 0, hurried: false }
}

/** Faults only develop while the machine is running. */
export function tickFaults(machine: LineMachine, own: MachineRun, made: number) {
  const worn = Math.min(1, own.wear / machine.wearSeconds)
  const aging = 1 + (wornFactor - 1) * worn
  own.wear++

  for (let index = 0; index < machine.faults.length; index++) {
    const fault = at(machine.faults, index)
    const progress = at(own.faults, index)
    if (progress.active && fault.kind === 'drift') {
      const speed = fault.perSecond * (progress.hurried ? hurriedFactor : 1)
      progress.drift += speed * (0.5 + next(own.luck.faults))
      if (pastLimit(fault, machine, own)) breakDown(own, index)
      continue
    }
    progress.left -= fault.kind === 'supply' ? made : aging
    if (progress.left > 0) continue
    if (fault.kind === 'drift') progress.active = true
    else breakDown(own, index)
  }
}

/** The safety stop. It trusts the sensor, as a real one does. */
function pastLimit(
  fault: Extract<LineFault, { kind: 'drift' }>,
  machine: LineMachine,
  own: MachineRun,
): boolean {
  const shown = at(own.readings, fault.readingIndex)
  if (fault.direction > 0) return shown >= fault.limit
  // Right after a start a reading is still climbing, which is not a fault.
  const settled = own.runningFor > at(machine.readings, fault.readingIndex).settleMinutes * 60 * 5
  return settled && shown <= fault.limit
}

export function breakDown(own: MachineRun, faultIndex: number) {
  if (own.brokenBy < 0) own.brokenBy = faultIndex
}

/** Extra rejects from a drift. They climb slowly at first and steeply near the limit. */
function extraRejects(machine: LineMachine, own: MachineRun, index: number): number {
  const fault = at(machine.faults, index)
  if (fault.kind !== 'drift' || !at(own.faults, index).active) return 0
  const nearness = Math.min(1, at(own.faults, index).drift / fault.distance)
  return fault.template.rejectsAtLimit * nearness * nearness
}

export function rejectShareNow(machine: LineMachine, own: MachineRun, most = 1): number {
  let share = machine.template.rejectShare
  for (let index = 0; index < machine.faults.length; index++) {
    share += extraRejects(machine, own, index)
  }
  return Math.min(most, share)
}

/**
 * Says what is wrong with new rejects, so that over time each defect gets its fair part.
 * Continuous machines come here almost every second, so it is written for speed.
 */
export function nameRejects(machine: LineMachine, own: MachineRun, rejected: number) {
  const { defectShares, faults, template } = machine
  const { defects, defectDebt } = own
  const all = rejectShareNow(machine, own, Infinity)
  let left = rejected
  for (let defect = 0; defect < defectShares.length; defect++) {
    let share = at(defectShares, defect) * template.rejectShare
    for (let index = 0; index < faults.length; index++) {
      const fault = at(faults, index)
      if (fault.kind === 'drift' && fault.defectIndex === defect) {
        share += extraRejects(machine, own, index)
      }
    }
    const debt = at(defectDebt, defect) + (rejected * share) / all
    const whole = Math.min(left, Math.max(0, Math.floor(debt)))
    defects[defect] = at(defects, defect) + whole
    defectDebt[defect] = debt - whole
    left -= whole
  }
  // Whatever rounding leaves over goes to the defects that are owed the most.
  for (; left > 0; left--) {
    let most = 0
    for (let defect = 1; defect < defectDebt.length; defect++) {
      if (at(defectDebt, defect) > at(defectDebt, most)) most = defect
    }
    defects[most] = at(defects, most) + 1
    defectDebt[most] = at(defectDebt, most) - 1
  }
}
