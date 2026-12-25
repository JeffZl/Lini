import { describe, expect, it } from 'vitest'
import { readSavedRun, saveVersion, type SavedRun } from '@/storage/savedRun'
import { templates } from '@/templates'
import { replySchema } from './messages'
import {
  act,
  catchUp,
  findLine,
  makePreview,
  newSession,
  restoreSession,
  skipIdle,
  step,
  takeHistory,
  takeLedger,
  takeSnapshot,
  type Session,
} from './session'

const hour = 3600
const today = 20_000 * 24 * hour
const tab = { readOnly: false, canContinue: false, saving: true }

const saveOf = ({ run, monitor, actions, speed, paused, role, challenge }: Session): SavedRun =>
  JSON.parse(
    JSON.stringify({
      version: saveVersion,
      factoryId: run.templateId,
      savedAt: 1,
      run,
      monitor,
      actions,
      speed,
      paused,
      role,
      challenge,
    }),
  ) as SavedRun

describe.each(templates.map(({ id }) => id))('a session of %s', (factoryId) => {
  const line = findLine(factoryId)
  if (!line) throw new Error('missing factory')
  const machine = line.template.machines[0]
  const machineId = machine?.id ?? ''
  const begin = () => newSession(line, 5, today)

  it('sends only messages the app accepts', () => {
    const session = begin()
    step(session, 5 * hour)
    act(session, { type: 'cutPower', seconds: 600 })
    expect(replySchema.safeParse(takeSnapshot(session, tab)).error).toBeUndefined()
    expect(replySchema.safeParse(takeHistory(session)).error).toBeUndefined()
    expect(replySchema.safeParse(takeLedger(session)).error).toBeUndefined()
  })

  it('continues from a save exactly where it was', () => {
    const session = begin()
    step(session, 3 * hour)
    act(session, { type: 'stop', machineId })
    const saved = readSavedRun(saveOf(session), line)
    if (!saved) throw new Error('the save was refused')
    const restored = restoreSession(line, saved)
    step(session, 2 * hour)
    step(restored, 2 * hour)
    expect(takeSnapshot(restored, tab)).toEqual(takeSnapshot(session, tab))
    expect(takeHistory(restored)).toEqual(takeHistory(session))
    expect(takeLedger(restored)).toEqual(takeLedger(session))
  })

  it.each<[string, (saved: SavedRun) => unknown]>([
    ['nothing', () => undefined],
    ['another version', (saved) => ({ ...saved, version: 0 })],
    ['an older factory', (saved) => ({ ...saved, run: { ...saved.run, templateVersion: 0 } })],
    ['a missing machine', (saved) => ({ ...saved, run: { ...saved.run, machines: [] } })],
    [
      'an overfull buffer',
      (saved) => ({ ...saved, run: { ...saved.run, buffers: saved.run.buffers.map(() => 1e12) } }),
    ],
    ['text as time', (saved) => ({ ...saved, run: { ...saved.run, time: 'noon' } })],
  ])('refuses a save with %s', (_name, damage) => {
    const session = begin()
    step(session, hour)
    expect(readSavedRun(damage(saveOf(session)), line)).toBeUndefined()
  })

  it('replays what a cut-off save missed, and only for the same run', () => {
    const session = newSession(line, 3, today)
    step(session, 600)
    const saved = saveOf(session)
    step(session, 300)

    const seen = { seed: 3, time: session.run.time }
    const resumed = restoreSession(line, structuredClone(saved))
    catchUp(resumed, seen)
    expect(resumed.run).toEqual(session.run)

    const other = restoreSession(line, structuredClone(saved))
    catchUp(other, { ...seen, seed: 4 })
    catchUp(other, { seed: 3, time: saved.run.time + 24 * hour })
    catchUp(other, { seed: 3, time: saved.run.time - 60 })
    expect(other.run).toEqual(saved.run)
  })

  it('counts output per shift, whatever the step size', () => {
    const outputs = [60, 7 * hour].map((size) => {
      const session = begin()
      for (let done = 0; done < 14 * hour; done += size) step(session, size)
      return takeSnapshot(session, tab)
    })
    expect(outputs[0]).toEqual(outputs[1])
    const last = outputs[0]?.machines.at(-1)
    const total = begin()
    step(total, 14 * hour)
    expect(last?.good).toBeLessThan(total.run.machines.at(-1)?.good ?? 0)
  })

  it('skips to the moment work starts again', () => {
    const session = begin()
    while (takeSnapshot(session, tab).resumesAt === null) step(session, 60)
    const { resumesAt } = takeSnapshot(session, tab)
    skipIdle(session)
    expect(session.run.time).toBe(resumesAt)
    expect(takeSnapshot(session, tab).resumesAt).toBeNull()
  })

  it('shows a command at once and tells who did it', () => {
    const session = begin()
    step(session, hour)
    const faultId = machine?.faults.find(({ kind }) => kind === 'drift')?.id ?? ''
    expect(act(session, { type: 'stop', machineId })).toEqual({ ok: true })
    expect(takeSnapshot(session, tab).machines[0]).toMatchObject({
      state: 'down',
      control: 'stopped',
    })
    act(session, { type: 'start', machineId })
    act(session, { type: 'causeFault', machineId, faultId })
    expect(session.actions.map(({ by }) => by)).toEqual(['technician', 'technician', 'simulation'])
  })

  it('does nothing while paused', () => {
    const session = begin()
    session.paused = true
    expect(act(session, { type: 'stop', machineId })).toEqual({ ok: false, reason: 'paused' })
    expect(session.actions).toEqual([])
  })

  it('makes a preview of one finished shift with trouble in it', () => {
    const { shift, machines } = makePreview(line)
    const states = new Set(machines.flatMap(({ segments }) => segments.map(({ state }) => state)))
    expect(shift.end - shift.start).toBe((line.template.shifts[0]?.minutes ?? 0) * 60)
    expect(states).toContain('down')
    expect(states).toContain('starved')
  })
})
