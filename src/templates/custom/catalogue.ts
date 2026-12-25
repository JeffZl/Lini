import type { MachineKind, MachineTemplate } from '@/engine/template'
import { drinks } from '../drinks'
import { electronics } from '../electronics'
import { food } from '../food'
import { furniture } from '../furniture'
import { garment } from '../garment'
import { plastic } from '../plastic'
import type { BlueprintMachine, Portion } from './blueprint'
import { portionsOf } from './copy'

/**
 * The machines a visitor can choose from: a general one of every kind, and all machines of
 * the six factories. A type brings the readings, faults and defects that go with it.
 */

export type MachineType = Pick<
  MachineTemplate,
  'name' | 'kind' | 'readings' | 'faults' | 'defects' | 'wearHours' | 'service'
> & {
  id: string
  /** What a new machine of this type starts with. */
  start: Pick<
    BlueprintMachine,
    'takes' | 'makes' | 'perHour' | 'buffer' | 'rejects' | 'stations' | 'failures' | 'setupMinutes'
  >
}

/** Failures in 100 running hours of a machine without wear. Refilling something is not one. */
const failuresOf = ({ faults }: Pick<MachineTemplate, 'faults'>) =>
  faults.reduce((sum, fault) => sum + (fault.kind === 'supply' ? 0 : 100 / fault.everyHours), 0)

const rounded = (value: number, digits: number) => Number(value.toFixed(digits))

const general = (
  id: string,
  kind: MachineKind,
  takes: Portion[],
  makes: Portion,
  perHour: number,
): MachineType => ({
  id: `general.${id}`,
  name: `builder.general.${id}`,
  kind,
  // All of this is an assumption, as for the machines of the six factories.
  readings: [
    {
      id: 'power',
      name: 'builder.reading.power',
      unit: 'unit.kilowatt',
      digits: 1,
      normal: 5,
      scatter: 0.1,
      atRest: 0.3,
      settleMinutes: 0.3,
      warnHigh: 6.5,
      high: 8,
    },
  ],
  faults: [
    {
      id: 'overload',
      name: 'builder.fault.overload',
      kind: 'drift',
      reading: 'power',
      towards: 'high',
      perMinute: 0.06,
      defect: 'damaged',
      rejectsAtLimit: 0.25,
      everyHours: 60,
      repairMinutes: [8, 20],
    },
    {
      id: 'jam',
      name: 'builder.fault.jam',
      kind: 'sudden',
      everyHours: 40,
      repairMinutes: [4, 14],
    },
  ],
  defects: [
    { id: 'damaged', name: 'builder.defect.damaged', weight: 2 },
    { id: 'wrongSize', name: 'builder.defect.wrongSize', weight: 1 },
  ],
  wearHours: 400,
  service: { everyHours: 150, minutes: 25 },
  start: {
    takes,
    makes,
    perHour,
    buffer: Math.max(20, Math.round(perHour / 3)),
    rejects: 1,
    stations: 1,
    failures: 4.2,
    setupMinutes: 5,
  },
})

const piece: Portion = { unit: 'piece', amount: 1 }

export const generalTypes: readonly MachineType[] = [
  general(
    'flow',
    'continuous',
    [{ unit: 'kilogram', amount: 1 }],
    { unit: 'kilogram', amount: 1 },
    200,
  ),
  general('counting', 'discrete', [piece], piece, 120),
  general('batch', 'batch', [{ unit: 'piece', amount: 10 }], { unit: 'piece', amount: 10 }, 120),
  general('assembly', 'assembly', [piece, { unit: 'piece', amount: 2 }], piece, 60),
  general('inspection', 'inspection', [piece], piece, 130),
]

/** Machines of the six factories, in groups of one factory each. */
export const factoryTypes: readonly { factoryId: string; name: string; types: MachineType[] }[] = [
  plastic,
  drinks,
  food,
  garment,
  furniture,
  electronics,
].map((template) => ({
  factoryId: template.id,
  name: template.name,
  types: template.machines.map((machine, row) => {
    const { speed, stations = 1, setupMinutes, rejectShare } = machine
    const { takes, makes, piecesPerUnit } = portionsOf(template, row)
    const perHour = (speed.amount * speed.pieces * (speed.per === 'hour' ? 1 : 60)) / piecesPerUnit
    return {
      ...machine,
      id: `${template.id}.${machine.id}`,
      start: {
        takes,
        makes,
        perHour: rounded(perHour, 1),
        buffer: template.buffers[row]?.capacity ?? Math.max(10, Math.round(perHour / 4)),
        rejects: rounded(rejectShare * 100, 1),
        stations,
        failures: rounded(failuresOf(machine), 1),
        setupMinutes,
      },
    }
  }),
}))

const all = new Map(
  [...generalTypes, ...factoryTypes.flatMap(({ types }) => types)].map((type) => [type.id, type]),
)

export const findType = (id: string) => all.get(id)
export { failuresOf }
