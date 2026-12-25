import {
  outputOf,
  templateSchema,
  type FaultTemplate,
  type MachineKind,
  type MachineTemplate,
  type ReadingTemplate,
  type Template,
} from './template'

/** A checked template with everything worked out that every simulated second needs. */
export interface Line {
  template: Template
  machines: LineMachine[]
  buffers: LineBuffer[]
  /** The machines that begin a branch. A straight line has one. */
  sources: number[]
  /** Mistakes that only an inspection machine further on finds, by its place and defect. */
  hidden: { machine: number; defect: number }[]
  /** For each minute of the day, whether the line is planned to run. */
  planned: boolean[]
}

export interface LineMachine {
  template: MachineTemplate
  kind: MachineKind
  /** What one cycle takes. `from` is the machine that makes it, or -1 for raw material. */
  inputs: { from: number; pieces: number }[]
  /** The inputs that bring a new product: all branches, or the raw material at the start. */
  gates: number[]
  /** The machine it supplies, or -1 at the end of the line. */
  to: number
  makes: number
  /** The drifts that spoil its own output, by their place in `faults` and `defects`. */
  spoilers: { fault: number; defect: number }[]
  /** Keeps the item it works on inside. */
  holds: boolean
  stations: number
  /** Cycles per second at full speed. */
  cyclesPerSecond: number
  readings: ReadingTemplate[]
  faults: LineFault[]
  /** For each reading, the faults that can move it. */
  driftsByReading: { faultIndex: number; direction: 1 | -1 }[][]
  wearSeconds: number
  setupSeconds: number
  service: { every: number; lasts: number }
  /** Of the rejects on a good day, the part that has each defect. */
  defectShares: number[]
}

export type LineFault =
  | {
      kind: 'drift'
      template: Extract<FaultTemplate, { kind: 'drift' }>
      readingIndex: number
      /** +1 towards the high limit, -1 towards the low one. */
      direction: 1 | -1
      limit: number
      /** How far the reading may move before it reaches the limit. */
      distance: number
      perSecond: number
      averageSeconds: number
      /** Its place in this machine's own defects, or else in the line's hidden ones. */
      defectIndex: number
      hiddenIndex: number
    }
  | {
      kind: 'sudden'
      template: Extract<FaultTemplate, { kind: 'sudden' }>
      averageSeconds: number
    }
  | { kind: 'supply'; template: Extract<FaultTemplate, { kind: 'supply' }>; lasts: number }

/** All in pieces. */
export interface LineBuffer {
  capacity: number
  normal: number
  restart: number
}

const minutesPerDay = 24 * 60

/** Reads an item that is known to exist, and says so loudly if it does not. */
export function at<T>(list: readonly T[], index: number): T {
  const item = list[index]
  if (item === undefined) throw new Error(`Nothing at position ${index} of ${list.length}.`)
  return item
}

/** Throws a ZodError when the template is broken. */
export function prepareLine(input: unknown): Line {
  const template = templateSchema.parse(input)
  const hidden = hiddenDefects(template)
  const machines = template.machines.map((_, row) => prepareMachine(template, row, hidden))
  return {
    template,
    machines,
    sources: machines.flatMap(({ inputs }, row) =>
      inputs.every(({ from }) => from < 0) ? [row] : [],
    ),
    hidden,
    buffers: template.buffers.map((buffer, index) => {
      const pieces = outputOf(template, index)?.pieces ?? 1
      return {
        capacity: Math.round(buffer.capacity * pieces),
        normal: Math.round(buffer.normal * pieces),
        restart: Math.round(buffer.restart * pieces),
      }
    }),
    planned: plannedMinutes(template),
  }
}

const defectPlace = ({ machines }: Template, defect: string) => {
  const machine = machines.findIndex(({ defects }) => defects.some(({ id }) => id === defect))
  return { machine, defect: at(machines, machine).defects.findIndex(({ id }) => id === defect) }
}

function hiddenDefects(template: Template) {
  const found = new Map<string, Line['hidden'][number]>()
  template.machines.forEach(({ faults }, row) => {
    for (const fault of faults) {
      if (fault.kind !== 'drift') continue
      const place = defectPlace(template, fault.defect)
      if (place.machine !== row) found.set(fault.defect, place)
    }
  })
  return [...found.values()]
}

function prepareMachine(line: Template, row: number, hidden: Line['hidden']): LineMachine {
  const template = at(line.machines, row)
  const { speed, takes, makes, service, defects, kind } = template
  const faults = template.faults.map((fault) => prepareFault(fault, line, row, hidden))
  const inputs = takes.map(({ material, pieces }) => ({
    from: line.machines.findIndex((other) => other.makes.material === material),
    pieces,
  }))
  const branches = inputs.flatMap(({ from }, input) => (from < 0 ? [] : [input]))
  const weights = defects.reduce((sum, { weight }) => sum + weight, 0)
  const piecesPerSecond = (speed.amount * speed.pieces) / (speed.per === 'hour' ? 3600 : 60)
  return {
    template,
    kind,
    inputs,
    gates: branches.length > 0 ? branches : [0],
    to: line.machines.findIndex((other) =>
      other.takes.some(({ material }) => material === makes.material),
    ),
    makes: makes.pieces,
    spoilers: faults.flatMap((fault, index) =>
      fault.kind === 'drift' && fault.defectIndex >= 0
        ? [{ fault: index, defect: fault.defectIndex }]
        : [],
    ),
    holds: kind !== 'continuous',
    stations: template.stations ?? 1,
    cyclesPerSecond: piecesPerSecond / makes.pieces,
    readings: template.readings,
    faults,
    driftsByReading: template.readings.map((_, reading) =>
      faults.flatMap((fault, faultIndex) =>
        fault.kind === 'drift' && fault.readingIndex === reading
          ? [{ faultIndex, direction: fault.direction }]
          : [],
      ),
    ),
    wearSeconds: template.wearHours * 3600,
    setupSeconds: Math.round(template.setupMinutes * 60),
    service: { every: service.everyHours * 3600, lasts: Math.round(service.minutes * 60) },
    defectShares: defects.map(({ weight }) => weight / weights),
  }
}

function prepareFault(
  fault: FaultTemplate,
  line: Template,
  row: number,
  hidden: Line['hidden'],
): LineFault {
  if (fault.kind === 'supply') return { kind: 'supply', template: fault, lasts: fault.lasts }
  const averageSeconds = fault.everyHours * 3600
  if (fault.kind === 'sudden') return { kind: 'sudden', template: fault, averageSeconds }

  const { readings } = at(line.machines, row)
  const place = defectPlace(line, fault.defect)
  const readingIndex = readings.findIndex(({ id }) => id === fault.reading)
  const reading = at(readings, readingIndex)
  const limit = reading[fault.towards]
  if (limit === undefined) throw new Error(`"${fault.id}" drifts towards a missing limit.`)
  return {
    kind: 'drift',
    template: fault,
    readingIndex,
    direction: fault.towards === 'high' ? 1 : -1,
    limit,
    distance: Math.abs(limit - reading.normal),
    perSecond: fault.perMinute / 60,
    averageSeconds,
    defectIndex: place.machine === row ? place.defect : -1,
    hiddenIndex: hidden.findIndex(
      ({ machine, defect }) => machine === place.machine && defect === place.defect,
    ),
  }
}

function plannedMinutes(template: Template): boolean[] {
  const planned = new Array<boolean>(minutesPerDay).fill(false)
  for (const shift of template.shifts) {
    for (let minute = 0; minute < shift.minutes; minute++) {
      const onBreak = shift.breaks.some(
        (pause) => minute >= pause.after && minute < pause.after + pause.minutes,
      )
      planned[(shift.start + minute) % minutesPerDay] = !onBreak
    }
  }
  return planned
}

/** Time is in simulated seconds since 1 January 1970, local time. */
export const isPlanned = (line: Line, time: number) =>
  line.planned[Math.floor(time / 60) % minutesPerDay] === true
