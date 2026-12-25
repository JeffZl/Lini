import { at, type Line, type LineMachine } from './line'
import { between } from './random'
import type { Crew } from './repair'
import type { MachineRun } from './run'

/** One of several stations side by side that does not work. The others go on. */
export interface StationOut {
  /** The fault that stopped it. */
  fault: number
  /** Seconds until the automatic crew arrives. */
  wait: number
  /** Seconds of work left, or 0 while nobody has begun. */
  left: number
}

export function stopStation(machine: LineMachine, own: MachineRun, fault: number) {
  if (own.out.length < machine.stations) own.out.push({ fault, wait: 0, left: 0 })
}

/** Whether a technician can fix it, or a person is missing. */
export function needsOperator(machine: LineMachine, { fault }: StationOut) {
  const { template } = at(machine.faults, fault)
  return template.kind === 'sudden' && template.needs === 'operator'
}

/** Starts work on every station that waits for it. Returns whether there was any. */
export function fixStations(machine: LineMachine, own: MachineRun, operators: boolean) {
  const waiting = own.out.filter(
    (station) => station.left === 0 && needsOperator(machine, station) === operators,
  )
  for (const station of waiting) startFixing(machine, own, station)
  return waiting.length > 0
}

function startFixing(machine: LineMachine, own: MachineRun, station: StationOut) {
  station.wait = 0
  station.left = seconds(own, at(machine.faults, station.fault).template.repairMinutes)
}

export function tickStations(line: Line, crew: Crew, machine: LineMachine, own: MachineRun) {
  for (const station of own.out) {
    if (station.left > 0) {
      station.left--
      if (station.left === 0) own.out = own.out.filter((other) => other !== station)
    } else if (crew === 'automatic') {
      if (station.wait === 0) station.wait = seconds(own, line.template.crewResponseMinutes)
      station.wait--
      if (station.wait === 0) startFixing(machine, own, station)
    }
  }
}

export const seconds = (own: MachineRun, range: readonly [number, number]) =>
  Math.max(1, Math.round(between(own.luck.repairs, range) * 60))
