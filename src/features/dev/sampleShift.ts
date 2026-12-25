import type { MachineState } from '@/model/state'

/**
 * A made-up plastic bag shift for judging the look. Every number is fixed.
 * Two things go wrong: the extruder overheats and starves everything after it,
 * then the cutter jams, starving packing and blocking everything before it.
 */

const at = (hours: number, minutes: number) => (hours * 60 + minutes) * 60

export const shiftStart = at(7, 0)
export const shiftEnd = at(15, 0)
export const sampleNow = at(14, 20)

export type MachineId = 'extruder' | 'printer' | 'cutter' | 'packer'
export type BufferId = 'film' | 'printed' | 'bags'
type ChainId = 'overheat' | 'jam'

/** Stops only. Everything between them is running. */
type Stop = [state: MachineState, start: number, end: number, chain?: ChainId]

const startUp: Stop = ['setup', shiftStart, at(7, 12)]
const lunch: Stop = ['idle', at(11, 0), at(11, 30)]

const stops: Record<MachineId, Stop[]> = {
  extruder: [
    startUp,
    ['down', at(9, 10), at(9, 48), 'overheat'],
    lunch,
    ['blocked', at(12, 58), at(13, 9), 'jam'],
  ],
  printer: [
    startUp,
    ['starved', at(9, 22), at(9, 56), 'overheat'],
    lunch,
    ['blocked', at(12, 44), at(13, 7), 'jam'],
  ],
  cutter: [
    startUp,
    ['starved', at(9, 35), at(10, 5), 'overheat'],
    lunch,
    ['down', at(12, 30), at(13, 5), 'jam'],
  ],
  packer: [
    startUp,
    ['starved', at(9, 41), at(10, 10), 'overheat'],
    lunch,
    ['starved', at(12, 36), at(13, 10), 'jam'],
  ],
}

export interface SampleSegment {
  id: string
  state: MachineState
  start: number
  end: number
  chainId?: ChainId
}

function toSegments(machine: MachineId): SampleSegment[] {
  const segments: SampleSegment[] = []
  let time = shiftStart
  const add = (state: MachineState, start: number, end: number, chainId?: ChainId) => {
    if (end > start) {
      segments.push({ id: `${machine}-${start}`, state, start, end, ...(chainId && { chainId }) })
    }
  }
  for (const [state, start, end, chain] of stops[machine]) {
    add('running', time, start)
    add(state, start, end, chain)
    time = end
  }
  add('running', time, sampleNow)
  return segments
}

export const machineIds: readonly MachineId[] = ['extruder', 'printer', 'cutter', 'packer']

export const segmentsOf: Record<MachineId, SampleSegment[]> = {
  extruder: toSegments('extruder'),
  printer: toSegments('printer'),
  cutter: toSegments('cutter'),
  packer: toSegments('packer'),
}

export const sampleChains = [
  { id: 'overheat', causeId: `extruder-${at(9, 10)}`, reason: 'overheat' },
  { id: 'jam', causeId: `cutter-${at(12, 30)}`, reason: 'jam' },
] as const

export function stateAt(machine: MachineId, time: number): MachineState {
  const segments = segmentsOf[machine]
  return (
    (segments.find(({ start, end }) => time >= start && time < end) ?? segments.at(-1))?.state ??
    'idle'
  )
}

type Points = readonly (readonly [time: number, value: number])[]

/** Straight lines between fixed points. */
function valueAt(points: Points, time: number): number {
  let before = points[0]
  for (const point of points) {
    if (point[0] > time) {
      if (!before) return point[1]
      const share = (time - before[0]) / (point[0] - before[0])
      return before[1] + share * (point[1] - before[1])
    }
    before = point
  }
  return before?.[1] ?? 0
}

export const buffers: readonly { id: BufferId; capacity: number; levels: Points }[] = [
  {
    id: 'film',
    capacity: 20,
    levels: [
      [at(7, 12), 7],
      [at(9, 10), 8],
      [at(9, 22), 0],
      [at(9, 56), 0],
      [at(11, 0), 8],
      [at(11, 30), 8],
      [at(12, 44), 8],
      [at(12, 58), 20],
      [at(13, 9), 20],
      [at(14, 20), 9],
    ],
  },
  {
    id: 'printed',
    capacity: 12,
    levels: [
      [at(7, 12), 5],
      [at(9, 22), 6],
      [at(9, 35), 0],
      [at(10, 5), 0],
      [at(11, 0), 5],
      [at(12, 30), 5],
      [at(12, 44), 12],
      [at(13, 7), 12],
      [at(14, 20), 5],
    ],
  },
  {
    id: 'bags',
    capacity: 40,
    levels: [
      [at(7, 12), 16],
      [at(9, 35), 18],
      [at(9, 41), 0],
      [at(10, 10), 0],
      [at(11, 0), 17],
      [at(12, 30), 18],
      [at(12, 36), 0],
      [at(13, 10), 0],
      [at(14, 20), 16],
    ],
  },
]

export const bufferLevelAt = (id: BufferId, time: number) =>
  valueAt(buffers.find((buffer) => buffer.id === id)?.levels ?? [], time)

/** The extruder warms slowly past its limit, then cools while it is down. */
const extruderTemperature: Points = [
  [at(7, 0), 168],
  [at(7, 12), 186],
  [at(8, 20), 188],
  [at(9, 10), 214],
  [at(9, 48), 184],
  [at(14, 20), 188],
]

export const extruderTemperatureAt = (time: number) => valueAt(extruderTemperature, time)

/** Handy moments to jump to. */
export const moments = {
  normal: at(8, 15),
  extruder: at(9, 44),
  cutter: at(13, 0),
}
