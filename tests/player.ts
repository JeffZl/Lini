import type { Challenge, ChallengeStatus } from '@/model/challenge'
import { act, findLine, newChallenge, step, takeSnapshot, type Session } from '@/worker/session'

const today = 20_000 * 24 * 3600
const every = 30
const tab = { readOnly: false, canContinue: false, saving: true }

export function begin(challenge: Challenge): Session {
  const line = findLine(challenge.factoryId)
  if (!line) throw new Error(`There is no factory "${challenge.factoryId}".`)
  return newChallenge(line, challenge, today)
}

/** Plays a whole challenge, solving every stop so many simulated seconds after it began. */
export function play(challenge: Challenge, reaction: number): ChallengeStatus {
  const session = begin(challenge)
  const waiting = new Map<string, number>()
  while (!session.challenge?.result) {
    step(session, every)
    const { machines, time } = takeSnapshot(session, tab)
    machines.forEach((own, index) => {
      const machineId = session.line.template.machines[index]?.id ?? ''
      for (const [type, isNeeded] of [
        ['repair', own.control === 'broken' || own.stationsToRepair > 0],
        ['staff', own.stationsToStaff > 0],
      ] as const) {
        const key = `${type} ${machineId}`
        if (!isNeeded) waiting.delete(key)
        else if (time - (waiting.get(key) ?? time) >= reaction) {
          act(session, { type, machineId })
          waiting.delete(key)
        } else if (!waiting.has(key)) waiting.set(key, time)
      }
    })
  }
  return session.challenge.result
}
