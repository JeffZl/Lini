import type { FaultTemplate, MachineTemplate, ReadingTemplate, Template } from './template'
import { templateSchema } from './template'

/** A checked template with everything worked out that every simulated second needs. */
export interface Line {
  template: Template
  machines: LineMachine[]
  buffers: LineBuffer[]
  /** For each minute of the day, whether the line is planned to run. */
  planned: boolean[]
}

export interface LineMachine {
  template: MachineTemplate
  takes: number
  makes: number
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
      defectIndex: number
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
  return {
    template,
    machines: template.machines.map(prepareMachine),
    buffers: template.buffers.map((buffer, index) => {
      const { pieces } = at(template.materials, index + 1)
      return {
        capacity: Math.round(buffer.capacity * pieces),
        normal: Math.round(buffer.normal * pieces),
        restart: Math.round(buffer.restart * pieces),
      }
    }),
    planned: plannedMinutes(template),
  }
}

function prepareMachine(template: MachineTemplate): LineMachine {
  const { speed, takes, makes, service, defects } = template
  const faults = template.faults.map((fault) => prepareFault(fault, template))
  const weights = defects.reduce((sum, { weight }) => sum + weight, 0)
  const piecesPerSecond = (speed.amount * speed.pieces) / (speed.per === 'hour' ? 3600 : 60)
  return {
    template,
    takes: takes.pieces,
    makes: makes.pieces,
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

function prepareFault(fault: FaultTemplate, { readings, defects }: MachineTemplate): LineFault {
  if (fault.kind === 'supply') return { kind: 'supply', template: fault, lasts: fault.lasts }
  const averageSeconds = fault.everyHours * 3600
  if (fault.kind === 'sudden') return { kind: 'sudden', template: fault, averageSeconds }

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
    defectIndex: defects.findIndex(({ id }) => id === fault.defect),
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
