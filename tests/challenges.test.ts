import { describe, expect, it } from 'vitest'
import { fullMarks, type Challenge } from '@/model/challenge'
import type { Oee } from '@/model/report'
import { judge } from '@/monitoring/challenge'
import { templates } from '@/templates'
import { challenges } from '@/templates/challenges'
import { act, skipIdle, step, takeLedger } from '@/worker/session'
import { replySchema } from '@/worker/messages'
import { begin, play } from './player'

const minute = 60

describe.each(challenges.map((challenge) => [challenge.id, challenge] as const))(
  'the challenge %s',
  (_id, challenge) => {
    it('names machines, faults and products that exist', () => {
      const template = templates.find(({ id }) => id === challenge.factoryId)
      for (const { machineId, faultId } of challenge.problems) {
        const machine = template?.machines.find(({ id }) => id === machineId)
        expect(machine?.faults.map(({ id }) => id)).toContain(faultId)
      }
      const { goal } = challenge
      if (goal.kind === 'order') {
        expect(template?.products.map(({ id }) => id)).toContain(goal.productId)
      }
    })

    it('is won by quick repairs, and lost by slow ones or none', () => {
      const quick = play(challenge, 8 * minute)
      const slow = play(challenge, 30 * minute)
      const none = play(challenge, Infinity)
      expect([quick.reached, slow.reached, none.reached]).toEqual([true, false, false])
      expect(quick.points.total).toBeGreaterThan(slow.points.total + 10)
      expect(slow.points.total).toBeGreaterThan(none.points.total + 10)
      expect(none.points.total).toBeLessThan(30)
    })

    it('ends exactly with the shift, whatever the size of the steps', () => {
      const small = begin(challenge)
      const large = begin(challenge)
      while (!small.challenge?.result) step(small, 60)
      step(large, 24 * 3600)
      expect(large.run.time).toBe(large.challenge?.endsAt)
      expect(large.paused).toBe(true)
      expect(large.challenge).toEqual(small.challenge)
      expect(large.run).toEqual(small.run)
    })
  },
)

describe('a run with a challenge', () => {
  const [challenge] = challenges
  if (!challenge) throw new Error('no challenge')

  it('refuses extra problems until it is over, and then goes on as usual', () => {
    const session = begin(challenge)
    const powerCut = { type: 'cutPower', seconds: 60 } as const
    expect(act(session, powerCut)).toEqual({ ok: false, reason: 'inChallenge' })
    step(session, 24 * 3600)
    const result = session.challenge?.result
    expect(result?.over).toBe(true)
    session.paused = false
    expect(act(session, powerCut)).toEqual({ ok: true })
    step(session, 3 * 3600)
    expect(session.run.time).toBeGreaterThan(result?.endsAt ?? Infinity)
    expect(takeLedger(session).challenge).toEqual(result)
  })

  it('can skip the break without missing a problem', () => {
    const session = begin(challenge)
    while (!session.challenge?.result) {
      step(session, 60)
      skipIdle(session)
    }
    const caused = session.actions.filter(({ command }) => command.type === 'causeFault')
    expect(caused.length).toBeGreaterThan(0)
  })

  it('sends a status the app accepts, from the first second on', () => {
    const session = begin(challenge)
    for (const seconds of [0, 1, 3 * 3600, 24 * 3600]) {
      step(session, seconds)
      expect(replySchema.safeParse(takeLedger(session)).error).toBeUndefined()
    }
  })
})

describe('judging', () => {
  const oee = (value: number | null) => ({ value }) as Oee
  const challenge: Challenge = {
    id: 'test',
    factoryId: 'plastic',
    seed: 1,
    goal: { kind: 'output', least: 80 },
    par: { output: 100, oee: 0.8, cost: 1000 },
    problems: [],
  }
  const at = (good: number, share: number | null, cost: number, goal = challenge.goal) =>
    judge(
      { ...challenge, goal },
      { endsAt: 10, time: 10, figures: { good, oee: oee(share), cost }, order: undefined },
    )

  it('gives points as worked out by hand', () => {
    expect(at(50, 0.4, 250).points).toEqual({ output: 20, oee: 15, cost: 23, total: 58 })
    expect(at(1000, 1, 0).points.total).toBe(100)
    expect(at(0, null, 5000).points.total).toBe(0)
    expect(fullMarks.output + fullMarks.oee + fullMarks.cost).toBe(100)
  })

  it('reaches a goal exactly at its limit', () => {
    expect([at(80, null, 0).reached, at(79.9, null, 0).reached]).toEqual([true, false])
    const byOee = { kind: 'oee', least: 0.7 } as const
    expect([at(0, 0.7, 0, byOee).reached, at(0, null, 0, byOee).reached]).toEqual([true, false])
    const byCost = { kind: 'cost', most: 500 } as const
    expect([at(0, 0, 500, byCost).reached, at(0, 0, 501, byCost).reached]).toEqual([true, false])
  })
})
