import type { MachineState } from '@/model/state'
import type { LineSignal, StateChange } from '@/model/signals'
import { tickFaults, newFaults, rejectShareNow, type FaultRun } from './faults'
import { changeProduct, tickChangeover, type Coming } from './changeover'
import { flow } from './flow'
import { at, isPlanned, type Line, type LineMachine } from './line'
import { createStream, next, type Stream } from './random'
import { tickRepair, type Crew } from './repair'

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
}

export interface MachineRun {
  state: MachineState
  /** Part of the current cycle that is done. 1 or more means finished. */
  progress: number
  /** Pieces of input loaded into the machine. */
  inside: number
  /** Pieces per minute during the last second. */
  speed: number
  /** Counters since the run began: input pieces, then output pieces. */
  taken: number
  good: number
  rejected: number
  /** Input pieces thrown away when changing product. */
  scrapped: number
  /** Rejects build up here until there is a whole piece to throw away. */
  rejectDebt: number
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
  /** Seconds of repair work left. */
  repairLeft: number
  /** What it makes, or null when there is nothing to make. */
  product: string | null
  coming: Coming[]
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
}

export function createRun(line: Line, options: RunOptions): Run {
  const { seed, startTime, crew, product = at(line.template.products, 0).id } = options
  const { id, version } = line.template
  return {
    templateId: id,
    templateVersion: version,
    seed,
    time: startTime,
    crew,
    powerOut: 0,
    materialDelayed: 0,
    machines: line.machines.map((machine) => createMachine(machine, seed, product)),
    buffers: line.buffers.map(({ normal }) => normal),
  }
}

function createMachine(machine: LineMachine, seed: number, product: string | null): MachineRun {
  const stream = (purpose: string) => createStream(seed, `${machine.template.id}/${purpose}`)
  const luck = {
    faults: stream('faults'),
    scatter: stream('scatter'),
    rejects: stream('rejects'),
    repairs: stream('repairs'),
  }
  return {
    state: 'idle',
    progress: 0,
    inside: 0,
    speed: 0,
    taken: 0,
    good: 0,
    rejected: 0,
    scrapped: 0,
    rejectDebt: 0,
    wear: 0,
    runningFor: 0,
    values: machine.readings.map(({ normal }) => normal),
    readings: machine.readings.map(({ normal }) => normal),
    faults: newFaults(machine, luck.faults),
    brokenBy: -1,
    stoppedByOperator: false,
    crewWait: 0,
    repairLeft: 0,
    product,
    coming: [],
    setupLeft: 0,
    luck,
  }
}

export interface Advanced {
  run: Run
  changes: StateChange[]
}

/** Both get the same signal object each time, so they must copy what they want to keep. */
export interface Watchers {
  onSecond?: (signal: LineSignal) => void
  /**
   * Called at every whole minute, with all state changes so far. May answer with the
   * product to make next, or null to stop making any.
   */
  onMinute?: (signal: LineSignal, changes: readonly StateChange[]) => string | null | undefined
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
  const signal = createSignal(run)
  for (let second = 0; second < seconds; second++) {
    tick(line, run, changes)
    const minutePassed = onMinute && run.time % 60 === 0
    if (onSecond || minutePassed) updateSignal(signal, run)
    onSecond?.(signal)
    if (minutePassed) {
      const next = onMinute(signal, changes)
      if (next !== undefined) changeProduct(line, run, next)
    }
  }
  return { run, changes }
}

function tick(line: Line, run: Run, changes: StateChange[]) {
  const planned = isPlanned(line, run.time)
  const hasPower = run.powerOut === 0

  // Last machine first, so a piece moves at most one machine per second.
  for (let index = line.machines.length - 1; index >= 0; index--) {
    const machine = at(line.machines, index)
    const own = at(run.machines, index)
    const from = own.state
    const madeProduct = own.product
    let changeover = false
    const madeBefore = own.good + own.rejected

    tickRepair(line, run.crew, machine, own)
    own.speed = 0
    const stopped = own.brokenBy >= 0 || own.stoppedByOperator
    if (!planned) own.state = 'idle'
    else if (!hasPower || stopped) own.state = 'down'
    else if (own.repairLeft > 0) own.state = 'setup'
    else if ((changeover = tickChangeover(line, run, index))) own.state = 'setup'
    else if (own.product === null) own.state = 'idle'
    else own.state = flow(line, run, index, rejectShareNow(machine, own))

    own.runningFor = own.state === 'running' ? own.runningFor + 1 : 0
    tickReadings(machine, own)
    if (own.state === 'running') tickFaults(machine, own, own.good + own.rejected - madeBefore)

    // A repair can turn into a product change without leaving the setup state.
    if (own.state !== from || (changeover && own.product !== madeProduct)) {
      changes.push({
        time: run.time,
        machineId: machine.template.id,
        from,
        to: own.state,
        product: own.product,
        changeover,
      })
    }
  }

  if (run.powerOut > 0) run.powerOut--
  if (run.materialDelayed > 0) run.materialDelayed--
  run.time++
}

/** Runs for every machine in every simulated second, so it is written for speed. */
function tickReadings(machine: LineMachine, own: MachineRun) {
  const running = own.state === 'running'
  for (let index = 0; index < machine.readings.length; index++) {
    const reading = at(machine.readings, index)
    let goal = running ? reading.normal : reading.atRest
    for (const { faultIndex, direction } of at(machine.driftsByReading, index)) {
      goal += direction * at(own.faults, faultIndex).drift
    }
    const value = at(own.values, index)
    const settled = value + (goal - value) / (reading.settleMinutes * 60)
    own.values[index] = settled
    // A machine at rest gives a steady reading.
    own.readings[index] = running
      ? settled + (next(own.luck.scatter) * 2 - 1) * reading.scatter
      : settled
  }
}

/** What sensors would report right now. */
export function createSignal(run: Run): LineSignal {
  return {
    time: run.time - 1,
    machines: run.machines.map(({ state, speed, good, rejected, readings, product }) => ({
      state,
      speed,
      good,
      rejected,
      product,
      readings: [...readings],
    })),
    buffers: [...run.buffers],
  }
}

function updateSignal(signal: LineSignal, run: Run) {
  signal.time = run.time - 1
  run.machines.forEach((own, index) => {
    const target = at(signal.machines, index)
    target.state = own.state
    target.speed = own.speed
    target.good = own.good
    target.rejected = own.rejected
    target.product = own.product
    own.readings.forEach((value, reading) => {
      target.readings[reading] = value
    })
  })
  run.buffers.forEach((level, index) => {
    signal.buffers[index] = level
  })
}
