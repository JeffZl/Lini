import { describe, expect, it } from 'vitest'
import { materialBalance } from '@/engine/balance'
import { prepareLine } from '@/engine/line'
import { templates } from '@/templates'
import {
  blueprintSchema,
  buildTemplate,
  checkBlueprint,
  copyFactory,
  factoryTypes,
  findType,
  generalTypes,
  limits,
  units,
  type Blueprint,
  type BlueprintMachine,
} from '@/templates/custom'
import { newSession, step, takeLedger } from '@/worker/session'

const id = 'customabcd1234'
const today = 20_000 * 86_400
const startOf = (type: string) => {
  const found = findType(type)
  if (!found) throw new Error(`no type ${type}`)
  return found.start
}
const copyOf = (factoryId: string) => {
  const template = templates.find((candidate) => candidate.id === factoryId)
  if (!template) throw new Error('missing factory')
  return copyFactory(template, id, 'Copy', (key) => key.slice(-20), startOf)
}
const machine = (number: number, type: string, changes: Partial<BlueprintMachine> = {}) => ({
  id: `m${number}`,
  type,
  name: null,
  x: 0,
  y: 0,
  to: null,
  ...startOf(type),
  ...changes,
})
const to = (number: number, input = 0) => ({ to: { machine: `m${number}`, input } })
const drawing = (...machines: BlueprintMachine[]): Blueprint => ({
  format: 1,
  id,
  version: 1,
  name: 'My factory',
  products: [{ name: 'Thing', margin: 100 }],
  machines,
})
const codes = (blueprint: Blueprint) =>
  checkBlueprint(blueprint).map(({ machineId, code }) => `${machineId ?? 'line'} ${code}`)

describe.each(templates.map((template) => [template.id, template] as const))(
  'a copy of %s',
  (factoryId, original) => {
    const built = buildTemplate(blueprintSchema.parse(copyOf(factoryId)))

    it('has no problems, and works at the same speeds', () => {
      expect(built.problems).toEqual([])
      if (!built.template) return
      const copy = prepareLine(built.template)
      const line = prepareLine(original)
      expect(built.template.machines.map(({ kind }) => kind)).toEqual(
        original.machines.map(({ kind }) => kind),
      )
      copy.machines.forEach((own, row) => {
        const { makes = 0, cyclesPerSecond = 0, inputs = [] } = line.machines[row] ?? {}
        expect(own.makes * own.cyclesPerSecond).toBeCloseTo(makes * cyclesPerSecond, 1)
        expect(own.inputs.map(({ from }) => from)).toEqual(inputs.map(({ from }) => from))
        expect((own.inputs[0]?.pieces ?? 0) / own.makes).toBeCloseTo(
          (inputs[0]?.pieces ?? 0) / makes,
          2,
        )
      })
      const bottleneck = original.machines.findIndex(({ id: own }) => own === original.bottleneck)
      expect(built.template.bottleneck).toBe(`m${bottleneck + 1}`)
    })

    it('runs for days like any other factory', () => {
      if (!built.template) throw new Error('not built')
      const line = prepareLine(built.template)
      const session = newSession(line, 3, today, 'automatic')
      // Into the shift of the fourth day.
      step(session, 3 * 86_400 + 6 * 3600)
      const { oee, orders } = takeLedger(session)
      expect(materialBalance(line, session.run).exact).toBe(true)
      expect(oee.value).toBeGreaterThan(0.5)
      expect(orders.filter(({ state }) => state === 'done').length).toBeGreaterThan(2)
    })
  },
)

describe('checks before starting', () => {
  it('accepts two machines that fit together', () => {
    expect(
      codes(drawing(machine(1, 'general.counting', to(2)), machine(2, 'general.counting'))),
    ).toEqual([])
  })

  it.each<[string, Blueprint, string[]]>([
    ['an empty floor', drawing(), ['line noMachines']],
    [
      'two lines',
      drawing(machine(1, 'general.counting'), machine(2, 'general.counting')),
      ['m1 twoEnds', 'm2 twoEnds'],
    ],
    [
      'a loop',
      drawing(
        machine(1, 'general.counting', to(2)),
        machine(2, 'general.counting', to(1)),
        machine(3, 'general.counting'),
      ),
      ['m1 loop', 'm2 loop'],
    ],
    ['a machine that supplies itself', drawing(machine(1, 'general.counting', to(1))), ['m1 loop']],
    [
      'units that do not match',
      drawing(machine(1, 'general.flow', to(2)), machine(2, 'general.counting')),
      ['m1 unitMismatch'],
    ],
    [
      'two suppliers for one input',
      drawing(
        machine(1, 'general.counting', to(3)),
        machine(2, 'general.counting', to(3)),
        machine(3, 'general.counting'),
      ),
      ['m2 inputTaken'],
    ],
    [
      'a connection to nowhere',
      drawing(machine(1, 'general.counting', to(9)), machine(2, 'general.counting')),
      ['m1 noSuchMachine'],
    ],
    [
      'an unknown type',
      drawing({ ...machine(1, 'general.counting'), type: 'x.y' }),
      ['m1 unknownType'],
    ],
    [
      'an assembly of one part',
      drawing(machine(1, 'general.assembly', { takes: [{ unit: 'piece', amount: 1 }] })),
      ['m1 wrongInputs'],
    ],
    [
      'part of a bottle',
      drawing(machine(1, 'general.counting', { makes: { unit: 'bottle', amount: 0.1 } })),
      ['m1 amountTooSmall'],
    ],
    [
      'a batch that takes days',
      drawing(machine(1, 'general.batch', { perHour: 1, makes: { unit: 'piece', amount: 100 } })),
      ['m1 cycleTooLong'],
    ],
    [
      'a buffer smaller than a batch',
      drawing(machine(1, 'general.batch', { buffer: 5, ...to(2) }), machine(2, 'general.counting')),
      ['m1 bufferTooSmall'],
    ],
    [
      'a line that finishes almost nothing',
      drawing(
        machine(1, 'general.counting', { perHour: 1, buffer: 500, ...to(2) }),
        machine(2, 'general.counting', { takes: [{ unit: 'piece', amount: 30 }] }),
      ),
      ['line lineTooSlow'],
    ],
    ['a missing name', { ...drawing(machine(1, 'general.counting')), name: ' ' }, ['line noName']],
  ])('refuses %s', (_name, blueprint, expected) => {
    expect(blueprintSchema.safeParse(blueprint).error).toBe(undefined)
    expect(codes(blueprint)).toEqual(expected)
    expect(buildTemplate(blueprint).template).toBe(null)
  })

  it('refuses files that are too large, extreme or not a factory at all', () => {
    const good = drawing(machine(1, 'general.counting'))
    const [only] = good.machines
    if (!only) throw new Error('missing machine')
    const broken: unknown[] = [
      null,
      [],
      'text',
      {},
      { ...good, extra: 1 },
      { ...good, id: 'plastic' },
      { ...good, name: 'x'.repeat(41) },
      { ...good, name: 'a\u202Eb' },
      { ...good, name: 'a\nb' },
      {
        ...good,
        machines: Array.from({ length: 13 }, (_, index) => ({ ...only, id: `m${index + 1}` })),
      },
      { ...good, machines: [{ ...only, perHour: Infinity }] },
      { ...good, machines: [{ ...only, perHour: 1e9 }] },
      { ...good, machines: [{ ...only, buffer: -1 }] },
      { ...good, machines: [{ ...only, x: 1e9 }] },
      { ...good, machines: [{ ...only, takes: [] }] },
      { ...good, machines: [only, only] },
    ]
    for (const value of broken) expect(blueprintSchema.safeParse(value).success).toBe(false)
  })
})

/** Repeatable chance, so a failure can be looked into. */
function dice(seed: number) {
  let state = seed
  const next = () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648
    return state / 2_147_483_648
  }
  return {
    next,
    pick: <T>(list: readonly T[]) => list[Math.floor(next() * list.length)] as T,
    /** Small and huge numbers are equally likely. */
    between: ({ min, max }: { min: number; max: number }) => {
      const low = Math.max(min, 0.01)
      return Math.min(max, Math.max(min, Number((low * (max / low) ** next()).toPrecision(3))))
    },
  }
}

const types = [...generalTypes, ...factoryTypes.flatMap(({ types: own }) => own)]

/** A line with wild numbers, joined the way the editor would allow. */
export function wild(seed: number): Blueprint {
  const { next, pick, between } = dice(seed)
  const count = 1 + Math.floor(next() * limits.machines)
  const machines: BlueprintMachine[] = []
  for (let number = count; number >= 1; number--) {
    const type = pick(types)
    const free = machines.flatMap(({ id: machineId, takes }) =>
      takes.flatMap(({ unit }, input) =>
        machines.some(({ to: used }) => used?.machine === machineId && used.input === input)
          ? []
          : [{ machine: machineId, input, unit }],
      ),
    )
    const place = machines.length === 0 ? undefined : pick(free)
    const amount = () => (next() < 0.5 ? 1 : Math.ceil(between({ min: 1, max: 60 })))
    machines.push({
      ...machine(number, type.id),
      takes: type.start.takes.map(() => ({ unit: pick(units), amount: amount() })),
      makes: { unit: place?.unit ?? pick(units), amount: amount() },
      to: place ? { machine: place.machine, input: place.input } : null,
      perHour: between(limits.perHour),
      buffer: between(limits.buffer),
      rejects: next() * limits.rejects.max,
      stations: Math.ceil(between(limits.stations)),
      failures: next() * limits.failures.max,
      setupMinutes: Math.round(next() * limits.setupMinutes.max),
    })
  }
  return drawing(...machines)
}

describe('extreme factories', () => {
  it('either run without losing a piece, or are refused with a reason', { timeout: 60_000 }, () => {
    let ran = 0
    for (let seed = 1; seed <= 1500; seed++) {
      const blueprint = blueprintSchema.parse(wild(seed))
      const { template, problems } = buildTemplate(blueprint)
      if (!template) {
        expect(problems.length, `seed ${seed}`).toBeGreaterThan(0)
        expect(
          problems.map(({ code }) => code),
          `seed ${seed}`,
        ).not.toContain('cannotRun')
        continue
      }
      ran++
      const line = prepareLine(template)
      const session = newSession(line, seed, today, 'automatic')
      const began = performance.now()
      step(session, 10 * 3600)
      expect(performance.now() - began, `seed ${seed}`).toBeLessThan(3000)
      expect(materialBalance(line, session.run).exact, `seed ${seed}`).toBe(true)
      takeLedger(session)
    }
    expect(ran).toBeGreaterThan(50)
  })
})
