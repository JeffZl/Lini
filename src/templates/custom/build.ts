import {
  templateSchema,
  type FaultTemplate,
  type MachineTemplate,
  type Template,
} from '@/engine/template'
import { unitPieces, type Blueprint, type BlueprintMachine } from './blueprint'
import { failuresOf, findType, type MachineType } from './catalogue'
import { checkBlueprint, type Problem } from './check'
import { bufferLevels, cycleOf, inOrder, paces } from './shape'

/** Turns a drawing into a factory like the six. Everything after this treats them the same. */

export type Built = { template: Template; problems: [] } | { template: null; problems: Problem[] }

/** Marks a name that somebody typed, which must not be translated. */
const typed = (name: string) => `=${name.trim()}`

/** Ids have to be unique in a factory, and the same type may be used twice. */
const own = (machine: BlueprintMachine, id: string) =>
  `${machine.id}${id.charAt(0).toUpperCase()}${id.slice(1)}`

const never = 1_000_000

export function buildTemplate(blueprint: Blueprint): Built {
  const problems = checkBlueprint(blueprint)
  if (problems.length > 0) return { template: null, problems }

  const order = inOrder(blueprint.machines)
  const { bottleneck, finished } = paces(order)
  const last = order.at(-1)
  const parsed = templateSchema.safeParse({
    id: blueprint.id,
    version: blueprint.version,
    name: typed(blueprint.name),
    materials: [
      ...order.flatMap((machine) =>
        machine.takes.flatMap(({ unit }, input) =>
          supplierOf(order, machine, input)
            ? []
            : [
                {
                  id: `${machine.id}In${input}`,
                  unit: `unit.${unit}`,
                  name: `unit.${unit}`,
                  pieces: unitPieces[unit],
                },
              ],
        ),
      ),
      ...order.map(({ id, makes: { unit } }) => ({
        id: `${id}Out`,
        unit: `unit.${unit}`,
        name: `unit.${unit}`,
        pieces: unitPieces[unit],
      })),
    ],
    machines: order.map((machine) => buildMachine(machine, order)),
    buffers: order
      .filter((machine) => machine !== last)
      .map((machine) => ({ material: `${machine.id}Out`, ...bufferLevels(machine, order) })),
    bottleneck: bottleneck?.id ?? '',
    shifts: [
      { name: 'shift.morning', start: 7 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
      {
        name: 'shift.evening',
        start: 15 * 60,
        minutes: 480,
        breaks: [{ after: 240, minutes: 30 }],
      },
    ],
    products: blueprint.products.map(({ name, margin }, index) => ({
      id: `p${index + 1}`,
      name: typed(name),
      margin,
    })),
    orderSizes: [3, 4.5, 2.2, 5].map((hours) => round(finished * hours)),
    shiftTarget: round(finished * 7.5 * 0.8),
    alarms: {
      readingMinutes: 2,
      stoppedMinutes: 2,
      // Well above what is normal here, over long enough to count some thirty items.
      rejectShare: Math.min(
        0.9,
        0.08 + (2 * Math.max(...order.map(({ rejects }) => rejects))) / 100,
      ),
      rejectMinutes: Math.min(60, Math.max(15, Math.ceil((30 / finished) * 60))),
      calmMinutes: 5,
    },
    reasons: ['powerCut', 'lateMaterial', 'operatorAway', 'cleaning', 'other'].map((id) => ({
      id,
      name: `reason.${id}`,
    })),
    crewResponseMinutes: [2, 8],
  })
  if (parsed.success) return { template: parsed.data, problems: [] }
  // The checks should have found it. If not, it is still refused instead of started.
  return { template: null, problems: [{ machineId: null, code: 'cannotRun' }] }
}

const supplierOf = (order: readonly BlueprintMachine[], { id }: BlueprintMachine, input: number) =>
  order.find(({ to }) => to?.machine === id && to.input === input)

/** Two digits are plenty for a made-up order or target. */
const round = (units: number) => Math.max(1, Math.round(Number(units.toPrecision(2))))

function buildMachine(
  machine: BlueprintMachine,
  order: readonly BlueprintMachine[],
): MachineTemplate {
  const type = findType(machine.type)
  if (!type) throw new Error(`There is no machine type "${machine.type}".`)
  const cycle = cycleOf(machine)
  const { unit } = machine.makes
  return {
    id: machine.id,
    name: machine.name?.trim() ? typed(machine.name) : type.name,
    kind: type.kind,
    takes: cycle.takes.map((pieces, input) => {
      const supplier = supplierOf(order, machine, input)
      return { material: supplier ? `${supplier.id}Out` : `${machine.id}In${input}`, pieces }
    }),
    makes: { material: `${machine.id}Out`, pieces: cycle.makes },
    stations: machine.stations,
    speed: {
      amount: machine.perHour,
      unit: `unit.${unit}sPerHour`,
      pieces: unitPieces[unit],
      per: 'hour',
    },
    rejectShare: machine.rejects / 100,
    defects: type.defects.map((defect) => ({ ...defect, id: own(machine, defect.id) })),
    wearHours: type.wearHours,
    service: type.service,
    setupMinutes: machine.setupMinutes,
    readings: type.readings,
    faults: type.faults.map((fault) => buildFault(fault, type, machine, order)),
  }
}

function buildFault(
  fault: FaultTemplate,
  type: MachineType,
  machine: BlueprintMachine,
  order: readonly BlueprintMachine[],
): FaultTemplate {
  const basics = { id: own(machine, fault.id) }
  if (fault.kind === 'supply') {
    // It lasts as long as before, also when the machine is faster now.
    const usual = type.start.perHour * unitPieces[type.start.makes.unit]
    const now = machine.perHour * unitPieces[machine.makes.unit]
    const lasts = Math.round((fault.lasts * now) / usual)
    return { ...fault, ...basics, lasts: Math.min(never, Math.max(1, lasts)) }
  }
  const everyHours =
    machine.failures > 0 ? (fault.everyHours * failuresOf(type)) / machine.failures : never
  if (fault.kind === 'drift') {
    return {
      ...fault,
      ...basics,
      everyHours,
      defect: defectFor(fault.defect, type, machine, order),
    }
  }
  const { stops, needs, ...whole } = fault
  // With only one station, the whole machine stops.
  return { ...whole, ...basics, everyHours, ...(machine.stations > 1 && { stops, needs }) }
}

/** A mistake may only be found further on, but only if this line has the inspection that does so. */
function defectFor(
  defect: string,
  type: MachineType,
  machine: BlueprintMachine,
  order: readonly BlueprintMachine[],
): string {
  if (type.defects.some(({ id }) => id === defect)) return own(machine, defect)
  let next = order.find(({ id }) => id === machine.to?.machine)
  while (next) {
    const found = findType(next.type)
    if (found?.kind === 'inspection' && found.defects.some(({ id }) => id === defect)) {
      return own(next, defect)
    }
    const { to } = next
    next = order.find(({ id }) => id === to?.machine)
  }
  return own(machine, type.defects[0]?.id ?? '')
}
