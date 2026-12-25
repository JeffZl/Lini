/** A shift with a goal, in which the same problems always come at the same time. */
export interface Challenge {
  id: string
  factoryId: string
  seed: number
  goal: ChallengeGoal
  /** What earns full marks for output and OEE, and the lost money that leaves none for cost. */
  par: { output: number; oee: number; cost: number }
  /** Minutes after the shift began, in order. */
  problems: { minute: number; machineId: string; faultId: string }[]
}

export type ChallengeGoal =
  /** An urgent order that has to be ready before the shift ends. */
  | { kind: 'order'; productId: string; quantity: number }
  | { kind: 'output'; least: number }
  | { kind: 'oee'; least: number }
  | { kind: 'cost'; most: number }

/** Points for each part. They add up to 100. */
export const fullMarks = { output: 40, oee: 30, cost: 30 } as const

export interface ChallengeStatus {
  id: string
  endsAt: number
  over: boolean
  /** While the shift goes on: whether the goal is met as things are now. */
  reached: boolean
  /** Finished units of the order in the goal, or 0 when the goal is something else. */
  delivered: number
  output: number
  oee: number | null
  cost: number
  points: { output: number; oee: number; cost: number; total: number }
}
