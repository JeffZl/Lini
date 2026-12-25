import type { Line } from '@/engine/line'
import { createSignal, type Breakdown } from '@/engine/run'
import type { ShiftTotals } from '@/model/report'
import { listDowntime } from '@/monitoring/downtime'
import { dayOf, weekOf } from '@/monitoring/reports'
import { listShifts } from '@/monitoring/totals'
import { newSession, step, type Session } from './session'

/**
 * The weeks before the visitor came. The same engine makes them, with a crew that
 * repairs by itself and an operator who enters what the crew found.
 */

/** Raise this when the way it is made changes, so older ones are made again. */
export const pastVersion = 3

export interface PastPart {
  start: number
  end: number
  seed: number
}

const weeks = 8
const parts = 4
const firstSeed = 2026
const day = 24 * 3600

/**
 * Eight whole weeks and the days of this week until yesterday, in parts that do not
 * depend on each other, so they can be made at the same time.
 */
export function pastParts(today: number): PastPart[] {
  const start = weekOf(today) - weeks * 7 * day
  const length = (weeks / parts) * 7 * day
  return Array.from({ length: parts }, (_, part) => ({
    start: start + part * length,
    end: part === parts - 1 ? dayOf(today) : start + (part + 1) * length,
    seed: firstSeed + part,
  }))
}

/** Yields the share that is done after each day. */
export function* simulatePast(line: Line, part: PastPart): Generator<number, ShiftTotals[]> {
  const { start, end, seed } = part
  const session = newSession(line, seed, start, 'automatic')
  for (let midnight = start + day; midnight <= end; midnight += day) {
    const { breakdowns } = step(session, midnight - session.run.time)
    explain(session, breakdowns)
    yield (midnight - start) / (end - start)
  }
  const { monitor, rules, run } = session
  return listShifts(monitor.totals, monitor, rules, createSignal(line, run))
}

function explain({ monitor, rules, run }: Session, breakdowns: readonly Breakdown[]) {
  for (const stop of listDowntime(monitor.history, monitor.reasons, rules, run.time)) {
    if (stop.reasonId !== null) continue
    const found = breakdowns.find(
      ({ machineId, time }) => machineId === stop.machineId && Math.abs(time - stop.start) <= 1,
    )
    monitor.reasons[stop.chainId] = found?.faultId ?? 'other'
  }
}
