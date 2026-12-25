import type { ServiceState, Work } from '@/model/desk'
import type { MachineTotals, Reliability } from '@/model/report'
import type { LineSignal } from '@/model/signals'
import type { StopHistory } from './history'
import type { Rules } from './rules'

/** Repairs, refills and preventive work, and how long each machine has run since the last of those. */
export interface MaintenanceBook {
  /** Running seconds since each machine was last serviced. */
  ranFor: number[]
  /** Oldest first. The last one of a machine may still be going on. */
  works: Work[]
}

const keepFor = 7 * 24 * 3600
/** Work that is due within a shift is worth planning now. */
const soon = 8 * 3600

/** The hour meters are read when monitoring is installed. */
export const createMaintenance = (meters: readonly number[]): MaintenanceBook => ({
  ranFor: [...meters],
  works: [],
})

/** Call once for every simulated minute. */
export function observeMaintenance(
  book: MaintenanceBook,
  history: StopHistory,
  rules: Rules,
  signal: LineSignal,
) {
  const time = signal.time + 1
  signal.machines.forEach(({ state, work }, row) => {
    if (state === 'running') book.ranFor[row] = (book.ranFor[row] ?? 0) + 60
    const machineId = rules.machines[row]?.id ?? ''
    const open = book.works.find((item) => item.machineId === machineId && item.end === null)
    if (open && open.kind !== work) {
      open.end = time
      if (open.kind === 'service') book.ranFor[row] = 0
    }
    if (work && open?.kind !== work) {
      book.works.push({
        id: `${machineId}-${time}`,
        machineId,
        kind: work,
        start: time,
        end: null,
        failedAt: work === 'repair' ? failureTime(history, row) : null,
      })
    }
  })
  if (book.works.some(({ end }) => end !== null && end < time - keepFor)) {
    book.works = book.works.filter(({ end }) => end === null || end >= time - keepFor)
  }
}

/** When the machine that is being repaired broke down, or null if it was still working. */
function failureTime({ machines }: StopHistory, row: number): number | null {
  const segments = machines[row]?.segments ?? []
  const last = segments.at(-1)
  // It may be repaired during a break.
  const stop = last?.state === 'idle' ? segments.at(-2) : last
  return stop?.state === 'down' ? stop.start : null
}

/** Failures that were repaired in this stretch of time, and how long the machine was out. */
export function failuresBetween(
  book: MaintenanceBook,
  machineId: string,
  from: number,
  to: number,
) {
  const repaired = book.works.filter(
    (work) =>
      work.machineId === machineId &&
      work.failedAt !== null &&
      work.end !== null &&
      work.end > from &&
      work.end <= to,
  )
  return {
    failures: repaired.length,
    repairSeconds: repaired.reduce(
      (sum, { failedAt, end }) => sum + (end ?? 0) - (failedAt ?? 0),
      0,
    ),
  }
}

/** What needs preventive work, the most urgent first. */
export function listServices(book: MaintenanceBook, rules: Rules): ServiceState[] {
  return rules.machines
    .map(({ id, serviceEvery }, row): ServiceState => {
      const ranFor = book.ranFor[row] ?? 0
      const left = serviceEvery - ranFor
      return {
        machineId: id,
        ranFor,
        every: serviceEvery,
        left,
        urgency: left <= 0 ? 'due' : left <= soon ? 'soon' : 'later',
      }
    })
    .sort((a, b) => a.left - b.left)
}

/**
 * MTBF = running time / number of failures
 * MTTR = time from failure to repaired / number of failures
 */
export function reliabilityOf({ states, failures, repairSeconds }: MachineTotals): Reliability {
  return {
    running: states.running,
    failures,
    mtbf: failures > 0 ? states.running / failures : null,
    mttr: failures > 0 ? repairSeconds / failures : null,
  }
}
