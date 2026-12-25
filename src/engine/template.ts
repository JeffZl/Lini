import { z } from 'zod'

/**
 * A factory as data. Material is counted in whole pieces, so nothing is ever
 * lost to rounding: film might be counted in grams and shown in rolls.
 *
 * Names are message keys, translated by the app.
 */

const id = z.string().regex(/^[a-z][a-zA-Z0-9]*$/, 'Use a short id such as "sealTemperature".')
const name = z.string().min(1).max(80)
const share = z.number().min(0).max(1)
const wholeAmount = z.int().min(1).max(1_000_000)
const minutes = z
  .number()
  .positive()
  .max(24 * 60)
const minutesRange = z
  .tuple([minutes, minutes])
  .refine(([low, high]) => low <= high, 'The shortest time must come first.')

const material = z.strictObject({
  id,
  name,
  /** The unit people read, such as "roll", and how many pieces it holds. */
  unit: name,
  pieces: wholeAmount,
})

const reading = z.strictObject({
  id,
  name,
  unit: name,
  digits: z.int().min(0).max(3),
  /** The value while running well. */
  normal: z.number(),
  /** Measurements scatter by up to this much either way. */
  scatter: z.number().min(0),
  /** The value it settles to while the machine stands still. */
  atRest: z.number(),
  settleMinutes: minutes,
  /** Safety limits. The machine stops itself when a drifting reading passes one. */
  low: z.number().optional(),
  high: z.number().optional(),
  /** Monitoring warns here, before the safety limit is reached. */
  warnLow: z.number().optional(),
  warnHigh: z.number().optional(),
})

const faultBasics = { id, name, repairMinutes: minutesRange }

const fault = z.discriminatedUnion('kind', [
  /** Develops slowly: a reading moves, rejects rise, then the safety limit stops the machine. */
  z.strictObject({
    ...faultBasics,
    kind: z.literal('drift'),
    reading: id,
    towards: z.enum(['low', 'high']),
    perMinute: z.number().positive(),
    /**
     * What is wrong with the rejects it causes. When an inspection machine further on
     * has this defect, the mistake is only found there.
     */
    defect: id,
    /** Extra rejects by the time the limit is reached. */
    rejectsAtLimit: share,
    /** Average running hours before it starts, for a machine without wear. */
    everyHours: z.number().positive(),
  }),
  /** Stops the machine at once. */
  z.strictObject({
    ...faultBasics,
    kind: z.literal('sudden'),
    everyHours: z.number().positive(),
    /** Only one of the stations side by side, while the others go on. */
    stops: z.literal('station').optional(),
    /** Nothing is broken: a person is missing, so an operator can solve it. */
    needs: z.literal('operator').optional(),
  }),
  /** Something used up along the way, such as labels, runs out. */
  z.strictObject({
    ...faultBasics,
    kind: z.literal('supply'),
    /** Pieces of output that one supply lasts for. */
    lasts: wholeAmount,
  }),
])

export const machineKinds = ['continuous', 'discrete', 'batch', 'assembly', 'inspection'] as const
export type MachineKind = (typeof machineKinds)[number]

const machine = z.strictObject({
  id,
  name,
  /**
   * continuous: output flows, and slows to a trickle rather than stopping.
   * discrete: finishes one cycle at a time and holds the item it is working on.
   * batch: loads everything at once, and then needs a fixed time.
   * assembly: puts several different parts together.
   * inspection: like discrete, but also finds mistakes made earlier in the line.
   */
  kind: z.enum(machineKinds),
  /** One cycle turns this much of each material into that much of the next. */
  takes: z
    .array(z.strictObject({ material: id, pieces: wholeAmount }))
    .min(1)
    .max(4),
  makes: z.strictObject({ material: id, pieces: wholeAmount }),
  /** Stations side by side that share the work, such as sewing machines. One if left out. */
  stations: z.int().min(1).max(50).optional(),
  /** The fastest it can run with all stations, in the unit people use for this machine. */
  speed: z.strictObject({
    amount: z.number().positive(),
    unit: name,
    /** Pieces of output in one of that unit. */
    pieces: wholeAmount,
    per: z.enum(['minute', 'hour']),
  }),
  /** Rejects while everything is well. */
  rejectShare: share,
  /** What can be wrong with a reject, and how often compared with the others on a good day. */
  defects: z
    .array(z.strictObject({ id, name, weight: z.number().positive() }))
    .min(1)
    .max(6),
  /** Running hours until it is fully worn, which triples its chance of faults. */
  wearHours: z.number().positive(),
  /** Preventive work, which makes it as good as new. */
  service: z.strictObject({ everyHours: z.number().positive(), minutes }),
  /** How long it takes to prepare for another product. */
  setupMinutes: z
    .number()
    .min(0)
    .max(24 * 60),
  readings: z.array(reading).max(4),
  faults: z.array(fault).max(8),
})

/** Amounts are in the unit people read, not in pieces. */
const buffer = z.strictObject({
  material: id,
  capacity: z.number().positive(),
  /** Where it settles on a healthy line. Machines ease off to keep it near here. */
  normal: z.number().positive(),
  /** A starved machine restarts with this much, and a blocked one with this much room. */
  restart: z.number().positive(),
})

const product = z.strictObject({
  id,
  name,
  /** Rupiah earned on one finished unit. */
  margin: z.number().min(0),
})

/** When monitoring raises an alarm. Reading limits are with the readings. */
const alarmRules = z.strictObject({
  /** A reading past its warning limit for this long. */
  readingMinutes: z.int().min(1).max(60),
  /** A machine that stopped by itself for this long. */
  stoppedMinutes: z.int().min(1).max(60),
  /** More rejects than this share, measured over so many minutes. */
  rejectShare: share,
  rejectMinutes: z.int().min(1).max(120),
  /** One of several stations stood still for this long. Ten minutes if left out. */
  stationMinutes: z.int().min(1).max(120).optional(),
  /** An alarm ends once everything was normal for this long. */
  calmMinutes: z.int().min(1).max(120),
})

const minuteOfDay = z
  .int()
  .min(0)
  .max(24 * 60 - 1)

const shift = z.strictObject({
  name,
  /** Minutes after midnight. A shift may run past midnight. */
  start: minuteOfDay,
  minutes: z
    .int()
    .min(1)
    .max(24 * 60),
  breaks: z.array(z.strictObject({ after: z.int().min(0), minutes: z.int().min(1) })).max(6),
})

export const templateSchema = z
  .strictObject({
    id,
    /** Raise this when a change makes older saved runs or reports wrong. */
    version: z.int().min(1),
    name,
    materials: z.array(material).min(2).max(40),
    /** In line order: each one comes after all machines that supply it, and the last one finishes. */
    machines: z.array(machine).min(1).max(12),
    /** One after each machine except the last, in the same order. */
    buffers: z.array(buffer).max(11),
    /** Line OEE is measured here. */
    bottleneck: id,
    shifts: z.array(shift).min(1).max(4),
    /** They share the line's units and speeds, and differ in name, margin and setup. */
    products: z.array(product).min(1).max(12),
    /** Finished units in the orders that the demo makes up. */
    orderSizes: z.array(wholeAmount).min(1).max(12),
    /** Good finished units a shift should make, until a manager sets another number. */
    shiftTarget: wholeAmount,
    alarms: alarmRules,
    /** Reasons for a stop besides the machine's own faults. */
    reasons: z.array(z.strictObject({ id, name })).max(12),
    /** How long the automatic crew takes to reach a stopped machine. */
    crewResponseMinutes: minutesRange,
  })
  .superRefine(checkLine)

export type Template = z.infer<typeof templateSchema>

/** What a machine makes. */
export const outputOf = (
  { materials, machines }: Pick<Template, 'materials' | 'machines'>,
  row: number,
) => materials.find(({ id }) => id === machines[row]?.makes.material)

/** The rows of the machines that supply this one. Empty at the start of the line. */
export const suppliersOf = ({ machines }: Pick<Template, 'machines'>, row: number): number[] =>
  (machines[row]?.takes ?? []).flatMap(({ material }) => {
    const supplier = machines.findIndex(({ makes }) => makes.material === material)
    return supplier < 0 ? [] : [supplier]
  })

export type MachineTemplate = Template['machines'][number]
export type FaultTemplate = MachineTemplate['faults'][number]
export type ReadingTemplate = MachineTemplate['readings'][number]

/** Given to planned stops by themselves, so no template may use them. */
export const plannedReasons = ['productChange', 'maintenance'] as const

type Draft = {
  materials: z.infer<typeof material>[]
  machines: z.infer<typeof machine>[]
  buffers: z.infer<typeof buffer>[]
  bottleneck: string
  shifts: z.infer<typeof shift>[]
  products: { id: string }[]
  reasons: { id: string }[]
}

/** Checks that need more than one field at a time. */
function checkLine(line: Draft, context: z.RefinementCtx) {
  const problem = (path: (string | number)[], message: string) =>
    context.addIssue({ code: 'custom', path, message })

  const reportRepeats = (path: (string | number)[], items: { id: string }[]) => {
    const seen = new Set<string>()
    items.forEach((item, index) => {
      if (seen.has(item.id)) problem([...path, index, 'id'], `"${item.id}" is used twice.`)
      seen.add(item.id)
    })
  }
  reportRepeats(['materials'], line.materials)
  reportRepeats(['machines'], line.machines)
  reportRepeats(['products'], line.products)
  reportRepeats(['reasons'], line.reasons)
  reportRepeats(
    ['machines'],
    line.machines.flatMap(({ defects }) => defects),
  )
  const faultIds = new Set<string>()
  line.machines.forEach(({ faults }, index) => {
    for (const { id: faultId } of faults) {
      if (faultIds.has(faultId)) {
        problem(['machines', index, 'faults'], `Another machine already has "${faultId}".`)
      }
    }
    for (const { id: faultId } of faults) faultIds.add(faultId)
  })
  for (const reason of plannedReasons) faultIds.add(reason)
  line.reasons.forEach((reason, index) => {
    if (faultIds.has(reason.id)) problem(['reasons', index], 'A fault already uses this id.')
  })

  if (line.buffers.length !== line.machines.length - 1) {
    problem(['buffers'], 'A line needs exactly one buffer after each machine except the last.')
  }
  if (!line.machines.some((candidate) => candidate.id === line.bottleneck)) {
    problem(['bottleneck'], 'The bottleneck must be one of the machines.')
  }

  line.machines.forEach((item, index) => {
    const at = ['machines', index]
    const takers = line.machines.filter(({ takes }) =>
      takes.some(({ material: taken }) => taken === item.makes.material),
    )
    const known = new Set(line.materials.map((stuff) => stuff.id))
    for (const { material: used } of [...item.takes, item.makes]) {
      if (!known.has(used)) problem(at, `There is no material "${used}".`)
    }
    if (line.machines.findIndex(({ makes }) => makes.material === item.makes.material) !== index) {
      problem([...at, 'makes'], 'Another machine already makes this material.')
    }
    const isLast = index === line.machines.length - 1
    if (takers.length !== (isLast ? 0 : 1)) {
      problem([...at, 'makes'], 'Exactly one machine must take it, or none at the end of the line.')
    }
    if (takers.some((taker) => line.machines.indexOf(taker) <= index)) {
      problem([...at, 'makes'], 'It must come before the machine that takes its output.')
    }
    item.faults.forEach((trouble, faultIndex) => {
      if (trouble.kind !== 'sudden') return
      if (trouble.stops === 'station' && (item.stations ?? 1) < 2) {
        problem([...at, 'faults', faultIndex, 'stops'], 'The machine has only one station.')
      }
      if (trouble.needs && trouble.stops !== 'station') {
        problem([...at, 'faults', faultIndex, 'needs'], 'Only a station can wait for an operator.')
      }
    })
    if (new Set(item.takes.map(({ material: taken }) => taken)).size !== item.takes.length) {
      problem([...at, 'takes'], 'It takes the same material twice.')
    }
    if ((item.kind === 'assembly') !== item.takes.length > 1) {
      problem([...at, 'takes'], 'Assembly needs several materials, and other machines exactly one.')
    }
    reportRepeats([...at, 'readings'], item.readings)
    reportRepeats([...at, 'faults'], item.faults)
    item.readings.forEach((sensor, sensorIndex) => {
      const { low = -Infinity, high = Infinity, normal, scatter } = sensor
      if (normal - scatter <= low || normal + scatter >= high) {
        problem(
          [...at, 'readings', sensorIndex],
          'Its normal value and scatter must stay inside the safety limits.',
        )
      }
      const { warnLow = low, warnHigh = high } = sensor
      if (
        warnLow < low ||
        warnHigh > high ||
        normal - scatter <= warnLow ||
        normal + scatter >= warnHigh
      ) {
        problem(
          [...at, 'readings', sensorIndex],
          'A warning limit must lie between the normal value and the safety limit.',
        )
      }
    })
    item.faults.forEach((trouble, faultIndex) => {
      if (trouble.kind !== 'drift') return
      const sensor = item.readings.find((candidate) => candidate.id === trouble.reading)
      if (sensor?.[trouble.towards] === undefined) {
        problem(
          [...at, 'faults', faultIndex],
          'A drift needs a reading with a safety limit on that side.',
        )
      }
      const finder = line.machines.findIndex(({ defects }) =>
        defects.some((defect) => defect.id === trouble.defect),
      )
      const later = finder > index && line.machines[finder]?.kind === 'inspection'
      if (finder !== index && !later) {
        problem(
          [...at, 'faults', faultIndex, 'defect'],
          'Neither this machine nor an inspection after it has this defect.',
        )
      }
    })
  })

  line.buffers.forEach((item, index) => {
    const stored = line.materials.find((stuff) => stuff.id === item.material)
    if (!stored || line.machines[index]?.makes.material !== item.material) {
      problem(['buffers', index, 'material'], 'It must hold the material made just before it.')
      return
    }
    if (item.normal >= item.capacity || item.restart >= item.normal) {
      problem(['buffers', index], 'Restart must be below normal, and normal below capacity.')
    }
    const oneCycle = Math.max(
      line.machines[index]?.makes.pieces ?? 0,
      ...line.machines.flatMap(({ takes }) =>
        takes.filter(({ material: taken }) => taken === item.material).map(({ pieces }) => pieces),
      ),
    )
    if (item.restart * stored.pieces < oneCycle) {
      problem(['buffers', index, 'restart'], 'It must be enough for at least one cycle.')
    }
  })

  const used = new Set<number>()
  line.shifts.forEach((item, index) => {
    for (let minute = item.start; minute < item.start + item.minutes; minute++) {
      const ofDay = minute % (24 * 60)
      if (used.has(ofDay)) {
        problem(['shifts', index], 'Shifts must not overlap.')
        break
      }
      used.add(ofDay)
    }
    if (item.breaks.some((pause) => pause.after + pause.minutes > item.minutes)) {
      problem(['shifts', index, 'breaks'], 'A break must end before its shift does.')
    }
  })
}
