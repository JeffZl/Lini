import { describe, expect, it } from 'vitest'
import { materialBalance } from '@/engine/balance'
import { templates } from '@/templates'
import { mayDo, roles } from '@/model/roles'
import type { Command } from '@/model/commands'
import type { DeskAction } from '@/model/desk'
import {
  act,
  doDeskWork,
  findLine,
  newSession,
  step,
  suddenNearMiddle,
  takeLedger,
} from '@/worker/session'

/** Alarms, downtime and orders on real runs. Every factory has to pass. */

const hour = 3600
const today = 20_000 * 24 * hour

describe.each(templates.map(({ id }) => id))('%s in use', (factoryId) => {
  const line = findLine(factoryId)
  if (!line) throw new Error('missing factory')
  const machines = line.template.machines
  const middle = suddenNearMiddle(machines)
  const sudden = middle?.faults.find(({ kind }) => kind === 'sudden')

  it('gives one breakdown one alarm, with the affected machines under it', () => {
    const session = newSession(line, 5, today)
    step(session, 600)
    act(session, { type: 'causeFault', machineId: middle?.id ?? '', faultId: sudden?.id ?? '' })
    // The slowest factory needs an hour to feel it everywhere.
    step(session, 1.25 * hour)
    const { alarms, downtime } = takeLedger(session)
    expect(alarms).toHaveLength(1)
    expect(alarms[0]).toMatchObject({ machineId: middle?.id, level: 'critical', state: 'active' })
    expect(alarms[0]?.affected).toHaveLength(machines.length - 1)
    expect(downtime).toHaveLength(1)
    expect(downtime[0]?.cost).toBeGreaterThan(0)
  })

  it.each([1, 5, 9])(
    'raises about one alarm for each breakdown over days, seeds from %i',
    (first) => {
      let breakdowns = 0
      let critical = 0
      for (let seed = first; seed < first + 4; seed++) {
        const session = newSession(line, seed, today, 'automatic')
        const broken = machines.map(() => false)
        for (let minute = 0; minute < 2 * 24 * 60; minute++) {
          step(session, 60)
          session.run.machines.forEach(({ brokenBy }, index) => {
            if (brokenBy >= 0 && !broken[index]) breakdowns++
            broken[index] = brokenBy >= 0
          })
        }
        const { alarms, orders } = takeLedger(session)
        critical += alarms.filter(({ level }) => level === 'critical').length
        expect(materialBalance(line, session.run).exact).toBe(true)

        const done = orders.filter(({ state }) => state === 'done')
        expect(done.length).toBeGreaterThan(1)
        for (const { delivered, quantity } of done) {
          expect(delivered).toBeGreaterThan(quantity * 0.9)
          expect(delivered).toBeLessThan(quantity * 1.1)
        }
      }
      expect(Math.abs(critical - breakdowns)).toBeLessThanOrEqual(Math.ceil(breakdowns * 0.1))
    },
  )

  it('refuses what a role may not do, and carries out the rest', () => {
    const machineId = machines[0]?.id ?? ''
    const productId = line.template.products[0]?.id ?? ''
    const dueAt = today + 48 * hour
    const tries: [Parameters<typeof mayDo>[1], Command | DeskAction][] = [
      ['operate', { type: 'stop', machineId }],
      ['plan', { type: 'addOrder', productId, quantity: 10, dueAt, urgent: false }],
      ['plan', { type: 'setTarget', units: 5 }],
    ]
    for (const role of roles) {
      for (const [permission, wish] of tries) {
        const session = newSession(line, 1, today)
        session.role = role
        const result =
          wish.type === 'stop' ? act(session, wish) : doDeskWork(session, wish as DeskAction)
        expect(result, `${role} ${wish.type}`).toEqual(
          mayDo(role, permission) ? { ok: true } : { ok: false, reason: 'wrongRole' },
        )
      }
    }
  })

  it('lets a reason be chosen from those that fit the machine', () => {
    const session = newSession(line, 5, today)
    step(session, 600)
    act(session, { type: 'causeFault', machineId: middle?.id ?? '', faultId: sudden?.id ?? '' })
    step(session, 600)
    const chainId = takeLedger(session).downtime[0]?.chainId ?? ''
    const explain = (reasonId: string) =>
      doDeskWork(session, { type: 'explain', chainId, reasonId })
    expect(explain(machines[0]?.faults[0]?.id ?? '')).toMatchObject({ reason: 'unknownReason' })
    expect(explain(sudden?.id ?? '')).toEqual({ ok: true })
    expect(takeLedger(session).downtime[0]?.reasonId).toBe(sudden?.id)
  })

  it('stops for lack of orders, and goes on when one arrives', () => {
    const session = newSession(line, 2, today, 'automatic')
    session.role = 'manager'
    const cancelAll = () => {
      for (const { id, state } of takeLedger(session).orders) {
        if (state === 'waiting') doDeskWork(session, { type: 'cancelOrder', orderId: id })
      }
    }
    cancelAll()
    for (let part = 0; part < 60 && session.run.machines.at(-1)?.product !== null; part++) {
      step(session, hour / 2)
      cancelAll()
    }
    expect(session.run.machines.every(({ state }) => state === 'idle')).toBe(true)
    doDeskWork(session, {
      type: 'addOrder',
      productId: line.template.products[0]?.id ?? '',
      quantity: 100,
      dueAt: session.run.time + 72 * hour,
      urgent: false,
    })
    // It may arrive outside working hours.
    for (let minute = 0; minute < 24 * 60 && !session.run.machines[0]?.product; minute++) {
      step(session, 60)
    }
    expect(session.run.machines[0]?.product).toBe(line.template.products[0]?.id)
  })
})
