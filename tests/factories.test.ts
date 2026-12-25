import { describe, expect, it } from 'vitest'
import { materialBalance } from '@/engine/balance'
import { execute } from '@/engine/execute'
import { prepareLine, type Line } from '@/engine/line'
import { advance, createRun, type Run } from '@/engine/run'
import type { Template } from '@/engine/template'
import en from '@/i18n/en.json'
import id from '@/i18n/id.json'
import zh from '@/i18n/zh.json'
import type { Command } from '@/model/commands'
import type { StateChange } from '@/model/signals'
import { templates } from '@/templates'

/** Every factory has to pass every test here. */

const hour = 3600
const shift = 8 * hour

const startOf = (line: Line) => (line.template.shifts[0]?.start ?? 0) * 60
const begin = (line: Line, seed: number, crew: 'automatic' | 'manual' = 'automatic') =>
  createRun(line, { seed, startTime: startOf(line), crew })

function command(line: Line, run: Run, order: Command): Run {
  const done = execute(line, run, order)
  expect(done.result, JSON.stringify(order)).toEqual({ ok: true })
  return done.run
}

/** The same factory where nothing ever goes wrong, open around the clock. */
const flawless = (template: Template) =>
  prepareLine({
    ...template,
    machines: template.machines.map((machine) => ({ ...machine, faults: [] })),
    shifts: [{ name: 'always', start: 0, minutes: 1440, breaks: [] }],
  })

/** The same factory where faults only happen when they are caused. */
const undisturbed = (template: Template) =>
  prepareLine({
    ...template,
    machines: template.machines.map((machine) => ({
      ...machine,
      faults: machine.faults.map((fault) =>
        fault.kind === 'supply' ? { ...fault, lasts: 1_000_000 } : { ...fault, everyHours: 1e9 },
      ),
    })),
  })

function namesIn(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) for (const item of value) namesIn(item, found)
  else if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      if ((key === 'name' || key === 'unit') && typeof inner === 'string') found.push(inner)
      else namesIn(inner, found)
    }
  }
  return found
}

const message = (messages: unknown, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (inner, part) => (inner as Record<string, unknown> | undefined)?.[part],
      messages,
    )

describe.each(templates.map((template) => [template.id, template] as const))(
  '%s',
  (_id, template) => {
    const line = prepareLine(template)
    const machineIds = template.machines.map((machine) => machine.id)

    it('is translated completely', () => {
      for (const key of namesIn(template)) {
        for (const messages of [id, en, zh])
          expect(message(messages, key), key).toBeTypeOf('string')
      }
    })

    it('has at least three typical problems', () => {
      expect(template.machines.flatMap(({ faults }) => faults).length).toBeGreaterThanOrEqual(3)
    })

    it('names the slowest machine as its bottleneck', () => {
      /** Finished pieces for each piece that a machine makes. */
      const worth: number[] = []
      for (let row = line.machines.length - 1; row >= 0; row--) {
        const follower = line.machines[line.machines[row]?.to ?? -1]
        const pieces = follower?.inputs.find(({ from }) => from === row)?.pieces ?? 1
        worth[row] = follower
          ? ((worth[line.machines.indexOf(follower)] ?? 0) * follower.makes) / pieces
          : 1
      }
      const speeds = line.machines.map(({ makes, cyclesPerSecond, template: { id } }, row) => ({
        id,
        speed: cyclesPerSecond * makes * (worth[row] ?? 0),
      }))
      speeds.sort((a, b) => a.speed - b.speed)
      expect(speeds[0]?.id).toBe(template.bottleneck)
    })

    it('never loses or creates material, checked every second of a rough shift', () => {
      let run = begin(line, 7)
      const troubles = template.machines.flatMap((machine) =>
        machine.faults.map((fault) => ({ machineId: machine.id, faultId: fault.id })),
      )
      for (let second = 0; second < shift; second++) {
        if (second % 1500 === 600) {
          const trouble = troubles[Math.floor(second / 1500) % troubles.length]
          if (trouble) run = execute(line, run, { type: 'causeFault', ...trouble }).run
        }
        if (second === 2 * hour) run = command(line, run, { type: 'cutPower', seconds: 300 })
        if (second === 5 * hour) run = command(line, run, { type: 'delayMaterial', seconds: 1800 })
        run = advance(line, run, 1).run
        if (!materialBalance(line, run).exact)
          throw new Error(`Material is off at second ${second}.`)
      }
      const { started, input, good, rejected, inMachines, inBuffers } = materialBalance(line, run)
      expect(good + rejected + inMachines + inBuffers).toBeCloseTo(started + input, 3)
      expect(rejected).toBeGreaterThan(0)
    })

    // 60 seeds in four parts, so each stays far from the time limit on a busy computer.
    it.each([0, 15, 30, 45])('never loses or creates material, seeds from %i', (first) => {
      for (let seed = first; seed < first + 15; seed++) {
        let run = begin(line, seed)
        for (let part = 0; part < 16; part++) {
          run = advance(line, run, hour).run
          expect(materialBalance(line, run).exact, `seed ${seed}, hour ${part}`).toBe(true)
        }
      }
    })

    it('passes a new product down the line without losing material', () => {
      const products = template.products.map(({ id }) => id)
      const orders = [...products.slice(1), null, ...products]
      for (let seed = 0; seed < 8; seed++) {
        let next = 0
        let run = begin(line, seed)
        const seen = machineIds.map((): (string | null)[] => [])
        for (let part = 0; part < 60; part++) {
          run = advance(line, run, 1200, {
            // Every other hour, so that several changes are under way at once.
            onMinute: ({ time }) => {
              const product = (time + 1) % 7200 === 0 ? orders[next++] : undefined
              if (product === undefined) return undefined
              return line.sources.map((row) => ({ row, product }))
            },
            onSecond: ({ machines }) => {
              machines.forEach(({ product }, index) => {
                if (seen[index]?.at(-1) !== product) seen[index]?.push(product)
              })
            },
          }).run
          expect(materialBalance(line, run).exact, `seed ${seed}, part ${part}`).toBe(true)
        }
        // Every machine makes the same products in the same order, some of them later.
        for (const made of seen) expect(seen[0]?.slice(0, made.length)).toEqual(made)
        expect(seen.at(-1)?.length).toBeGreaterThan(orders.length - 2)
      }
    })

    it('gives the same result for the same seed, in any step size, and after saving', () => {
      const cause: Command = {
        type: 'causeFault',
        machineId: machineIds[0] ?? '',
        faultId: template.machines[0]?.faults[0]?.id ?? '',
      }
      const play = (step: number, save: boolean) => {
        let run = begin(line, 42)
        const changes: StateChange[] = []
        for (let second = 0; second < shift; second += step) {
          if (second === hour) run = command(line, run, cause)
          const next = advance(line, run, step)
          run = save ? (JSON.parse(JSON.stringify(next.run)) as Run) : next.run
          changes.push(...next.changes)
        }
        return { run, changes }
      }
      const whole = play(hour, false)
      expect(play(60, true)).toEqual(whole)
      expect(play(15, false)).toEqual(whole)
      expect(advance(line, begin(line, 43), shift).run).not.toEqual(whole.run)
    })

    it('runs a whole day without a false stop when nothing is wrong', () => {
      const healthy = flawless(template)
      const { run, changes } = advance(healthy, begin(healthy, 3), 24 * hour)
      expect(changes.filter(({ from }) => from !== 'idle')).toEqual([])
      run.buffers.forEach((level, index) => {
        const buffer = healthy.buffers[index]
        expect(level).toBeGreaterThan((buffer?.normal ?? 0) * 0.5)
        expect(level).toBeLessThan(((buffer?.normal ?? 0) + (buffer?.capacity ?? 0)) / 2)
      })
    })

    it.each(machineIds.map((machineId, index) => [machineId, index] as const))(
      'spreads a stop at the %s in both directions, nearest machine first',
      (machineId, stopped) => {
        const healthy = flawless(template)
        let run = advance(healthy, begin(healthy, 5), hour).run
        run = command(healthy, run, { type: 'stop', machineId })
        const { run: later, changes } = advance(healthy, run, 3 * hour)
        /** The machines that are supplied by the stopped one, directly or not. */
        const following: number[] = []
        for (let row = healthy.machines[stopped]?.to ?? -1; row >= 0;) {
          following.push(row)
          row = healthy.machines[row]?.to ?? -1
        }
        // Everything else fills up, also a branch that only meets the stopped one later on.
        expect(later.machines.map(({ state }) => state)).toEqual(
          machineIds.map((_, index) =>
            index === stopped ? 'down' : following.includes(index) ? 'starved' : 'blocked',
          ),
        )
        const order = changes.map((change) => machineIds.indexOf(change.machineId))
        expect(order.filter((index) => following.includes(index))).toEqual(following)
        healthy.machines.forEach(({ to }, index) => {
          if (to < 0 || index === stopped || following.includes(index)) return
          expect(order.indexOf(index)).toBeGreaterThan(order.indexOf(to))
        })

        // Once it starts again, everything recovers without stuttering.
        run = command(healthy, later, { type: 'start', machineId })
        const recovery = advance(healthy, run, 4 * hour)
        expect(recovery.run.machines.every(({ state }) => state === 'running')).toBe(true)
        expect(recovery.changes).toHaveLength(machineIds.length)
      },
    )

    const faults = template.machines.flatMap((machine, index) =>
      machine.faults.map(
        (fault) => [`${machine.id}: ${fault.id}`, index, machine.id, fault] as const,
      ),
    )

    const stopsStation = (fault: (typeof faults)[number][3]) =>
      fault.kind === 'sudden' && fault.stops === 'station'

    it.each(faults.filter(([, , , fault]) => stopsStation(fault)))(
      '%s only slows the machine down until the station works again',
      (_name, index, machineId, fault) => {
        const quiet = undisturbed(template)
        let run = advance(quiet, begin(quiet, 11, 'manual'), 1800).run
        run = command(quiet, run, { type: 'causeFault', machineId, faultId: fault.id })
        const speed = (seconds: number) => {
          const later = advance(quiet, run, seconds).run
          const made = (later.machines[index]?.good ?? 0) - (run.machines[index]?.good ?? 0)
          run = later
          return made / seconds
        }
        const slow = speed(hour / 2)
        expect(run.machines[index]).toMatchObject({ state: 'running', brokenBy: -1 })
        expect(run.machines[index]?.out).toHaveLength(1)

        const needs = fault.kind === 'sudden' ? fault.needs : undefined
        run = command(quiet, run, { type: needs === 'operator' ? 'staff' : 'repair', machineId })
        run = advance(quiet, run, Math.ceil(fault.repairMinutes[1] * 60) + 1).run
        expect(run.machines[index]?.out).toEqual([])
        expect(speed(hour / 2)).toBeGreaterThan(slow)
      },
    )

    const stopping = faults.filter(([, , , fault]) => !stopsStation(fault))
    it.each(stopping)('%s stops the machine until it is repaired', (_name, index, _id, fault) => {
      const quiet = undisturbed(template)
      const machineId = machineIds[index] ?? ''
      /** Some mistakes are only found by an inspection further on. */
      const finder =
        fault.kind === 'drift'
          ? template.machines.findIndex(({ defects }) =>
              defects.some((defect) => defect.id === fault.defect),
            )
          : index
      let rejected = 0
      let made = 0
      // Several runs, because a slow machine makes only a few pieces before it stops.
      for (let seed = 11; seed < 17; seed++) {
        let run = advance(quiet, begin(quiet, seed, 'manual'), 1800).run
        run = command(quiet, run, { type: 'causeFault', machineId, faultId: fault.id })
        const before = run.machines[finder]
        let seconds = 0
        while (run.machines[index]?.brokenBy === -1 && seconds < 2 * hour) {
          run = advance(quiet, run, 10).run
          seconds += 10
        }
        expect(run.machines[index]?.brokenBy).toBeGreaterThanOrEqual(0)

        // It gives a warning: minutes of a moving reading and rising rejects.
        if (fault.kind === 'drift') expect(seconds).toBeGreaterThan(180)
        // What is still on its way to the inspection gets there within the hour.
        const found = (finder === index ? run : advance(quiet, run, hour).run).machines[finder]
        rejected += (found?.rejected ?? 0) - (before?.rejected ?? 0)
        made += (found?.good ?? 0) - (before?.good ?? 0)

        run = command(quiet, run, { type: 'repair', machineId })
        run = advance(quiet, run, Math.ceil(fault.repairMinutes[1] * 60) + 1).run
        expect(run.machines[index]?.brokenBy).toBe(-1)
      }
      if (fault.kind === 'drift') {
        const usual = template.machines[finder]?.rejectShare ?? 0
        expect(rejected / (made + rejected)).toBeGreaterThan(2 * usual)
      }
    })

    it('has a believable shift: some trouble, but mostly running', () => {
      let running = 0
      let planned = 0
      let shortest = Infinity
      const lastChange = new Map<string, number>()
      for (let seed = 100; seed < 130; seed++) {
        const { changes } = advance(line, begin(line, seed), shift, {
          onSecond: ({ machines }) => {
            for (const { state } of machines) {
              if (state === 'idle') continue
              planned++
              if (state === 'running') running++
            }
          },
        })
        lastChange.clear()
        for (const { machineId, from, to, time } of changes) {
          const since = time - (lastChange.get(machineId) ?? -Infinity)
          if ((from === 'starved' || from === 'blocked') && to === 'running') {
            shortest = Math.min(shortest, since)
          }
          lastChange.set(machineId, time)
        }
      }
      expect(running / planned).toBeGreaterThan(0.8)
      expect(running / planned).toBeLessThan(0.98)
      // A wait of a few seconds would only be noise on the ribbon.
      expect(shortest).toBeGreaterThanOrEqual(20)
    })
  },
)
