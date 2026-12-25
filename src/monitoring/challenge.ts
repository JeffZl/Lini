import { fullMarks, type Challenge, type ChallengeStatus } from '@/model/challenge'
import type { Order } from '@/model/desk'
import type { ReportFigures } from '@/model/report'

interface Situation {
  endsAt: number
  time: number
  /** Of the shift so far, or undefined before its first hour has begun. */
  figures: Pick<ReportFigures, 'good' | 'oee' | 'cost'> | undefined
  /** The order in the goal, when there is one. */
  order: Order | undefined
}

/** How a challenge is going, or how it went once its shift is over. */
export function judge(
  { id, goal, par }: Challenge,
  { endsAt, time, figures, order }: Situation,
): ChallengeStatus {
  const output = Math.floor(figures?.good ?? 0)
  const oee = figures?.oee.value ?? null
  const cost = figures?.cost ?? 0
  const delivered = order?.delivered ?? 0

  const reached = {
    order: () =>
      goal.kind === 'order' &&
      delivered >= goal.quantity &&
      order?.closedAt !== undefined &&
      (order.closedAt ?? Infinity) <= endsAt,
    output: () => goal.kind === 'output' && output >= goal.least,
    oee: () => goal.kind === 'oee' && (oee ?? 0) >= goal.least,
    cost: () => goal.kind === 'cost' && cost <= goal.most,
  }[goal.kind]()

  const share = (value: number) => Math.min(1, Math.max(0, value))
  const points = {
    output: Math.round(fullMarks.output * share(output / par.output)),
    oee: Math.round(fullMarks.oee * share((oee ?? 0) / par.oee)),
    cost: Math.round(fullMarks.cost * share(1 - cost / par.cost)),
  }
  return {
    id,
    endsAt,
    over: time >= endsAt,
    reached,
    delivered,
    output,
    oee,
    cost,
    points: { ...points, total: points.output + points.oee + points.cost },
  }
}
