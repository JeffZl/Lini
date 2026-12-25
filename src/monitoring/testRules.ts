import type { LineSignal, MachineSignal } from '@/model/signals'
import type { Rules } from './rules'

const hour = 3600

/** A line of three machines with easy numbers, open all day in shifts of eight hours. */
export const testRules = (changes: Partial<Rules> = {}): Rules => ({
  machines: ['a', 'b', 'c'].map((id, row) => ({
    id,
    before: row > 0 ? [row - 1] : [],
    after: row < 2 ? row + 1 : null,
    inWork: 0,
    stations: 1,
    readings: [{ id: 'heat', normal: 100, warnLow: -Infinity, warnHigh: 110, warmUpMinutes: 1 }],
    defects: [`${id}Bent`],
    serviceEvery: 100 * hour,
    reasons: [`${id}Jam`],
    unitsPerPiece: 1,
  })),
  alarms: {
    readingMinutes: 2,
    stoppedMinutes: 2,
    rejectShare: 0.05,
    rejectMinutes: 5,
    calmMinutes: 3,
    stationMinutes: 4,
  },
  products: [
    { id: 'red', margin: 10 },
    { id: 'blue', margin: 20 },
  ],
  reasons: ['other'],
  sources: [0],
  bottleneck: 0,
  // One a second.
  fullSpeed: 1,
  ratedSpeed: 1,
  startLevels: [10, 10],
  setupSeconds: 60,
  orderSizes: [100],
  shiftTarget: 1000,
  isPlanned: () => true,
  shiftAt: (time) => {
    const start = Math.floor(time / (8 * hour)) * 8 * hour
    return { name: 'shift', start, end: start + 8 * hour }
  },
  shiftEndAfter: (time) => (Math.floor(time / (8 * hour)) + 1) * 8 * hour,
  finishAfter: (from, seconds) => Math.round(from + seconds),
  ...changes,
})

/** What the sensors say at the end of a minute. */
export function testSignal(
  minute: number,
  machines: Partial<MachineSignal>[],
  buffers = [10, 10],
): LineSignal {
  return {
    time: minute * 60 - 1,
    machines: machines.map((own) => ({
      state: 'running',
      speed: 60,
      good: 0,
      rejected: 0,
      defects: [own.rejected ?? 0],
      work: null,
      stationsOut: 0,
      withoutOperator: 0,
      readings: [100],
      product: 'red',
      ...own,
    })),
    buffers,
  }
}
