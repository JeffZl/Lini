import { describe, expect, it } from 'vitest'
import { createSignal } from '@/engine/run'
import { machineStates } from '@/model/state'
import { dayOf } from '@/monitoring/reports'
import { listShifts } from '@/monitoring/totals'
import { readSavedPast } from '@/storage/past'
import { templates } from '@/templates'
import { pastParts, pastVersion, simulatePast, type PastPart } from '@/worker/past'
import { findLine, newSession, step, takeLedger, takeReport } from '@/worker/session'
import { replySchema } from '@/worker/messages'

/** Reports on real runs. Every factory has to pass. */

const hour = 3600
const day = 24 * hour
/** A Friday. */
const today = Date.UTC(2026, 11, 25) / 1000

describe.each(templates.map(({ id }) => id))('reports of %s', (factoryId) => {
  const line = findLine(factoryId)
  if (!line) throw new Error('missing factory')
  const make = (part: PastPart) => {
    const days = simulatePast(line, part)
    for (let done = days.next(); ; done = days.next()) if (done.done) return done.value
  }
  const latest = pastParts(today).at(-1)
  if (!latest) throw new Error('missing part')
  // The last days are enough here. The browser tests make all of it.
  const past = make({ ...latest, start: today - 4 * day })

  it('accounts for every second and every piece of a run', () => {
    const session = newSession(line, 5, today, 'automatic')
    const began = session.run.time
    // Long enough for the first shifts to be closed, and ending inside an hour.
    step(session, 9 * day + 1234)
    const { monitor, rules, run } = session
    const shifts = listShifts(monitor.totals, monitor, rules, createSignal(line, run))
    expect(monitor.totals.shifts.length).toBeGreaterThan(0)
    const hours = shifts.flatMap((shift) => shift.hours)
    run.machines.forEach((own, row) => {
      const totals = hours.map(({ machines }) => machines[row])
      expect(totals.reduce((sum, item) => sum + (item?.good ?? 0), 0)).toBe(own.good)
      expect(totals.reduce((sum, item) => sum + (item?.rejected ?? 0), 0)).toBe(own.rejected)
    })
    for (const { start, end, machines } of hours) {
      expect(start).toBeGreaterThanOrEqual(began)
      for (const { states } of machines) {
        expect(machineStates.reduce((sum, state) => sum + states[state], 0)).toBe(end - start)
      }
    }
  })

  it('gives the same totals whatever the step size', () => {
    const [small, large] = [97, 30 * hour].map((size) => {
      const session = newSession(line, 3, today, 'automatic')
      for (let left = 30 * hour; left > 0; left -= size) step(session, Math.min(size, left))
      return takeReport(session, [], 'day', today)
    })
    expect(small).toEqual(large)
  })

  it('shows the same line OEE on the floor and in the report', () => {
    const session = newSession(line, 5, today)
    step(session, 5 * hour)
    const report = takeReport(session, past, 'shift', session.run.time)
    expect(report?.figures.oee).toEqual(takeLedger(session).oee)
    expect(report?.ribbon).toHaveLength(line.machines.length)
    expect(replySchema.safeParse({ type: 'report', id: 1, report }).error).toBe(undefined)
  })

  it('makes believable past data that ends yesterday, always the same', () => {
    expect(make({ ...latest, start: today - 4 * day })).toEqual(past)
    expect(past.length).toBe(4 * line.template.shifts.length)
    expect(dayOf(past.at(-1)?.start ?? 0)).toBe(today - day)
    const session = newSession(line, 5, today)
    const report = takeReport(session, past, 'day', today - day)
    const { oee, good, target } = report?.figures ?? {}
    expect(oee?.value).toBeGreaterThan(0.6)
    expect(oee?.value).toBeLessThan(0.95)
    expect((good ?? 0) / (target ?? 1)).toBeGreaterThan(0.8)
    expect((good ?? 0) / (target ?? 1)).toBeLessThan(1.25)
    expect(report?.reasons.every(({ reasonId }) => reasonId !== null)).toBe(true)
  })

  it('covers eight whole weeks and this one, without a gap', () => {
    const parts = pastParts(today)
    expect(parts[0]?.start).toBe(Date.UTC(2026, 9, 26) / 1000)
    parts.slice(1).forEach(({ start }, before) => expect(start).toBe(parts[before]?.end))
    expect(parts.at(-1)?.end).toBe(today)
  })

  it('uses saved past data only for the same day and factory version', () => {
    const wanted = { version: pastVersion, today }
    const saved = { ...wanted, templateVersion: line.template.version, shifts: past }
    expect(readSavedPast(saved, line, wanted)).toEqual(past)
    expect(readSavedPast({ ...saved, today: today - day }, line, wanted)).toBeUndefined()
    expect(readSavedPast({ ...saved, templateVersion: 0 }, line, wanted)).toBeUndefined()
    expect(readSavedPast({ ...saved, version: 0 }, line, wanted)).toBeUndefined()
    expect(readSavedPast({ ...saved, shifts: [{}] }, line, wanted)).toBeUndefined()
    expect(readSavedPast(undefined, line, wanted)).toBeUndefined()
  })
})
