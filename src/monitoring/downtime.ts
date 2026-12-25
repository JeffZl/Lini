import type { Downtime, ReasonTotal } from '@/model/desk'
import type { Segment } from '@/model/history'
import { lostMargin, lostUnits } from './cost'
import type { StopHistory } from './history'
import type { Rules } from './rules'

/** Reasons chosen by people, by chain. */
export type Reasons = Record<string, string>

const plannedReason = ({ changeover, service }: Segment) =>
  changeover ? 'productChange' : service ? 'maintenance' : undefined

const shortest = 60

/** Every stop of more than a minute at its cause, newest first. */
export function listDowntime(
  { machines, chains }: StopHistory,
  reasons: Reasons,
  rules: Rules,
  now: number,
): Downtime[] {
  const byChain = new Map<string, { row: number; segment: Segment }[]>()
  machines.forEach(({ segments }, row) => {
    for (const segment of segments) {
      if (!segment.chainId) continue
      const stops = byChain.get(segment.chainId)
      if (stops) stops.push({ row, segment })
      else byChain.set(segment.chainId, [{ row, segment }])
    }
  })
  const length = ({ start, end }: Segment) => (end ?? now) - start

  return chains
    .flatMap(({ id, causeId }): Downtime[] => {
      const stops = byChain.get(id) ?? []
      const cause = stops.find(({ segment }) => segment.id === causeId)
      const perRow = machines.map((_, row) =>
        stops
          .filter((stop) => stop.row === row)
          .reduce((sum, { segment }) => sum + length(segment), 0),
      )
      // When all machines stopped at once, the one that stood longest speaks for them.
      const row = cause?.row ?? perRow.indexOf(Math.max(...perRow))
      const own = stops.filter((stop) => stop.row === row).map(({ segment }) => segment)
      const first = own[0]
      const last = own.at(-1)
      const seconds = perRow[row] ?? 0
      if (!first || !last || seconds < shortest) return []

      const planned = plannedReason(first)
      const atBottleneck = stops.filter((stop) => stop.row === rules.bottleneck)
      return [
        {
          chainId: id,
          machineId: causeId === null ? null : (machines[row]?.machineId ?? null),
          state: first.state,
          start: first.start,
          end: last.end,
          seconds,
          reasonId: planned ?? reasons[id] ?? null,
          planned: planned !== undefined,
          affected: machines.flatMap(({ machineId }, other) =>
            other !== row && (perRow[other] ?? 0) > 0
              ? [{ machineId, seconds: perRow[other] ?? 0 }]
              : [],
          ),
          lostUnits: atBottleneck.reduce(
            (sum, { segment }) => sum + lostUnits(rules, length(segment)),
            0,
          ),
          cost: atBottleneck.reduce(
            (sum, { segment }) => sum + lostMargin(rules, length(segment), segment.product),
            0,
          ),
        },
      ]
    })
    .sort((a, b) => b.start - a.start)
}

/** Lost time by reason, the largest first. */
export function totalByReason(stops: readonly Downtime[]): ReasonTotal[] {
  const totals = new Map<string | null, ReasonTotal>()
  for (const { reasonId, planned, seconds, cost } of stops) {
    const total = totals.get(reasonId) ?? { reasonId, planned, seconds: 0, cost: 0, stops: 0 }
    total.seconds += seconds
    total.cost += cost
    total.stops++
    totals.set(reasonId, total)
  }
  return [...totals.values()].sort((a, b) => b.seconds - a.seconds)
}
