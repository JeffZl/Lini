import type { MachineState } from '@/model/state'
import type { LineSignal, StateChange, WorkKind } from '@/model/signals'
import { tickFaults, newFaults, type FaultRun } from './faults'
import { changeProduct, tickChangeover, type Coming, type NextProduct } from './changeover'
import { flow } from './flow'
import { at, isPlanned, type Line, type LineMachine } from './line'
import { createStream, next, type Stream } from './random'
import { crewWillService, tickRepair, type Crew } from './repair'
import { needsOperator, type StationOut } from './stations'

/**
 * Everything about a running line, as plain data that can be saved and loaded.
 * This is the engine's private truth. Monitoring only gets `LineSignal`.
 */
export interface Run {
  templateId: string
  templateVersion: number
  seed: number
  /** Simulated seconds since 1 January 1970, local time. */
  time: number
  crew: Crew
  /** Seconds left. */
  powerOut: number
  materialDelayed: number
  machines: MachineRun[]
  /** Pieces. */
  buffers: number[]
  /** For each buffer, the flawed pieces in it that an inspection may still find. */
  flaws: number[][]
}

export interface MachineRun {
  state: MachineState
  /** Part of the current cycle that is done. 1 or more means finished. */
  progress: number
  /** 1 while it holds the material of a cycle, and 0 while it is empty. */
  loaded: number
  /** Pieces per minute during the last second. */
  speed: number
  /** Cycles it took material for since the run began. */
  drawn: number
  /** Pieces it made since the run began. */
  good: number
  rejected: number
  /** Pieces of each input thrown away when changing product. */
  scrapped: number[]
  /** Flawed pieces inside, of each kind that is found later. */
  flaws: number[]
  /** Rejects build up here until there is a whole piece to throw away. */
  rejectDebt: number
  /** The rejects by what was wrong with them, and what each defect is still owed. */
  defects: number[]
  defectDebt: number[]
  /** Running seconds since it was last as good as new. */
  wear: number
  /** Seconds since it last started. */
  runningFor: number
  /** True values, without measurement scatter. */
  values: number[]
  /** What the sensors show. */
  readings: number[]
  faults: FaultRun[]
  /** The fault that stopped it, or -1. */
  brokenBy: number
  stoppedByOperator: boolean
  /** Seconds until the automatic crew arrives. */
  crewWait: number
  /** What a technician is doing to it, and the seconds left. */
  work: WorkKind | null
  repairLeft: number
  /** What it makes, or null when there is nothing to make. */
  product: string | null
  /** For each input. */
  coming: Coming[][]
  /** Stations that do not work. */
  out: StationOut[]
  /** Seconds left to prepare for the product. */
  setupLeft: number
  luck: { faults: Stream; scatter: Stream; rejects: Stream; repairs: Stream }
}

export interface RunOptions {
  seed: number
  startTime: number
  /** `automatic` repairs by itself. `manual` waits for a repair command. */
  crew: Crew
  /** The first one of the template if left out. */
  product?: string | null
  /** Machines that have worked before, instead of new ones. */
  used?: boolean
}

export function createRun(line: Line, options: RunOptions): Run {
  const { seed, startTime, crew, used, product = at(line.template.products, 0).id } = options
  const count = line.machines.length
  const { id, version } = line.template
  return {
    templateId: id,
    templateVersion: version,
    seed,
    time: startTime,
    crew,
    powerOut: 0,
    materialDelayed: 0,
    machines: line.machines.map((machine, index) => ({
      ...createMachine(machine, seed, product),
      flaws: line.hidden.map(() => 0),
      // Spread out evenly, so one is nearly due and the others follow one by one.
      wear: used
        ? Math.round((machine.service.every * (((index + seed) % count) + 0.95)) / count)
        : 0,
    })),
    buffers: line.buffers.map(({ normal }) => normal),
    flaws: line.buffers.map(() => line.hidden.map(() => 0)),
  }
}

function createMachine(machine: LineMachine, seed: number, product: string | null) {
  const stream = (purpose: string) => createStream(seed, `${machine.template.id}/${purpose}`)
  const luck = {
    faults: stream('faults'),
    scatter: stream('scatter'),
    rejects: stream('rejects'),
    repairs: stream('repairs'),
  }
  return {
    state: 'idle' as MachineState,
    progress: 0,
    loaded: 0,
    speed: 0,
    drawn: 0,
    good: 0,
    rejected: 0,
    scrapped: machine.inputs.map(() => 0),
    rejectDebt: 0,
    defects: machine.defectShares.map(() => 0),
    defectDebt: machine.defectShares.map(() => 0),
    wear: 0,
    runningFor: 0,
    values: machine.readings.map(({ normal }) => normal),
    readings: machine.readings.map(({ normal }) => normal),
    faults: newFaults(machine, luck.faults),
    brokenBy: -1,
    stoppedByOperator: false,
    crewWait: 0,
    repairLeft: 0,
    work: null,
    product,
    coming: machine.inputs.map(() => []),
    out: [],
    setupLeft: 0,
    luck,
  }
}

/** What a repair crew finds at a machine. Monitoring is never told: a person has to enter it. */
export interface Breakdown {
  time: number
  machineId: string
  faultId: string
}

export interface Advanced {
  run: Run
  changes: StateChange[]
  breakdowns: Breakdown[]
}

/** Both get the same signal object each time, so they must copy what they want to keep. */
export interface Watchers {
  onSecond?: (signal: LineSignal) => void
  /**
   * Called at every whole minute, with all state changes so far. May answer with the
   * products to make next at the start of the line, or null to stop making any.
   */
  onMinute?: (
    signal: LineSignal,
    changes: readonly StateChange[],
  ) => readonly NextProduct[] | undefined
}

/** Moves the line forward and returns a new run. The given one is not changed. */
export function advance(
  line: Line,
  before: Run,
  seconds: number,
  { onSecond, onMinute }: Watchers = {},
): Advanced {
  const run = structuredClone(before)
  const changes: StateChange[] = []
  const breakdowns: Breakdown[] = []
  const signal = createSignal(line, run)
  const end = run.time + seconds
  while (run.time < end) {
    // Nights take no time to simulate. The plan only changes at whole minutes.
    if (!onSecond && run.time % 60 === 0 && !isPlanned(line, run.time) && isResting(line, run)) {
      run.time = Math.min(end, run.time + 60)
    } else {
      tick(line, run, changes, breakdowns)
    }
    const minutePassed = onMinute && run.time % 60 === 0
    if (onSecond || minutePassed) updateSignal(line, signal, run)
    onSecond?.(signal)
    if (minutePassed) {
      for (const next of onMinute(signal, changes) ?? []) changeProduct(line, run, next)
    }
  }
  return { run, changes, breakdowns }
}

function tick(line: Line, run: Run, changes: StateChange[], breakdowns: Breakdown[]) {
  const planned = isPlanned(line, run.time)
  const hasPower = run.powerOut === 0

  // Last machine first, so a piece moves at most one machine per second.
  for (let index = line.machines.length - 1; index >= 0; index--) {
    const machine = line.machines[index]
    const own = run.machines[index]
    if (!machine || !own) continue
    const from = own.state
    const madeProduct = own.product
    let changeover = false
    const madeBefore = own.good + own.rejected

    tickRepair(line, run.crew, planned, machine, own)
    own.speed = 0
    const stopped = own.brokenBy >= 0 || own.stoppedByOperator || own.out.length >= machine.stations
    if (!planned) own.state = 'idle'
    else if (!hasPower || stopped) own.state = 'down'
    else if (own.repairLeft > 0) own.state = 'setup'
    else if ((changeover = tickChangeover(line, run, index, machine, own))) own.state = 'setup'
    else if (own.product === null) own.state = 'idle'
    else own.state = flow(line, run, index, machine, own)

    own.runningFor = own.state === 'running' ? own.runningFor + 1 : 0
    tickReadings(machine, own)
    if (own.state === 'running') {
      tickFaults(machine, own, own.good + own.rejected - madeBefore)
      const fault = machine.faults[own.brokenBy]
      if (fault) {
        breakdowns.push({
          time: run.time,
          machineId: machine.template.id,
          faultId: fault.template.id,
        })
      }
    }

    // A repair can turn into a product change without leaving the setup state.
    if (own.state !== from || (changeover && own.product !== madeProduct)) {
      changes.push({
        time: run.time,
        machineId: machine.template.id,
        from,
        to: own.state,
        product: own.product,
        changeover,
        service: own.state === 'setup' && own.work === 'service',
      })
    }
  }

  if (run.powerOut > 0) run.powerOut--
  if (run.materialDelayed > 0) run.materialDelayed--
  run.time++
}

/** Close enough that no display shows the difference. */
const settledWithin = 1e-6

/** Nothing can change until work starts again: every machine is idle and has cooled down. */
const isResting = (line: Line, { crew, powerOut, materialDelayed, machines }: Run) =>
  powerOut === 0 &&
  materialDelayed === 0 &&
  machines.every(
    (own, index) =>
      own.state === 'idle' &&
      own.repairLeft === 0 &&
      own.out.length === 0 &&
      (crew === 'manual' ||
        (own.brokenBy < 0 && !crewWillService(at(line.machines, index), own))) &&
      own.values.every((value, reading) => value === restingValue(line, own, index, reading)),
  )

function restingValue(line: Line, own: MachineRun, index: number, reading: number) {
  const machine = at(line.machines, index)
  let goal = at(machine.readings, reading).atRest
  for (const { faultIndex, direction } of at(machine.driftsByReading, reading)) {
    goal += direction * at(own.faults, faultIndex).drift
  }
  return goal
}

/** Runs for every machine in every simulated second, so it is written for speed. */
function tickReadings(machine: LineMachine, own: MachineRun) {
  const running = own.state === 'running'
  for (let index = 0; index < machine.readings.length; index++) {
    const reading = machine.readings[index]
    if (!reading) continue
    let goal = running ? reading.normal : reading.atRest
    const drifts = machine.driftsByReading[index]
    if (drifts && drifts.length > 0) {
      for (const { faultIndex, direction } of drifts) {
        goal += direction * (own.faults[faultIndex]?.drift ?? 0)
      }
    }
    const value = own.values[index] ?? 0
    const settled =
      Math.abs(goal - value) < settledWithin
        ? goal
        : value + (goal - value) / (reading.settleMinutes * 60)
    own.values[index] = settled
    // A machine at rest gives a steady reading.
    own.readings[index] = running
      ? settled + (next(own.luck.scatter) * 2 - 1) * reading.scatter
      : settled
  }
}

/** What sensors would report right now. */
export function createSignal(line: Line, run: Run): LineSignal {
  return {
    time: run.time - 1,
    machines: run.machines.map((own, index) => ({
      state: own.state,
      speed: own.speed,
      good: own.good,
      rejected: own.rejected,
      defects: [...own.defects],
      product: own.product,
      work: own.work,
      ...stationsNow(at(line.machines, index), own),
      readings: [...own.readings],
    })),
    buffers: [...run.buffers],
  }
}

const stationsNow = (machine: LineMachine, own: MachineRun) => ({
  stationsOut: own.out.length,
  withoutOperator: own.out.filter((station) => needsOperator(machine, station)).length,
})

function updateSignal(line: Line, signal: LineSignal, run: Run) {
  signal.time = run.time - 1
  run.machines.forEach((own, index) => {
    const target = at(signal.machines, index)
    target.state = own.state
    target.speed = own.speed
    target.good = own.good
    target.rejected = own.rejected
    target.product = own.product
    target.work = own.work
    if (target.stationsOut > 0 || own.out.length > 0) {
      Object.assign(target, stationsNow(at(line.machines, index), own))
    }
    own.defects.forEach((pieces, defect) => {
      target.defects[defect] = pieces
    })
    own.readings.forEach((value, reading) => {
      target.readings[reading] = value
    })
  })
  run.buffers.forEach((level, index) => {
    signal.buffers[index] = level
  })
}
