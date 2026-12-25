import type { MachineTemplate, Template } from './template'

/** A tiny line for tests: slow, simple numbers, open all day, and no faults of its own. */
export function testMachine(
  id: string,
  from: string,
  to: string,
  changes: Partial<MachineTemplate> = {},
): MachineTemplate {
  return {
    id,
    name: id,
    kind: 'discrete',
    takes: [{ material: from, pieces: 1 }],
    makes: { material: to, pieces: 1 },
    speed: { amount: 6, unit: 'piecesPerMinute', pieces: 1, per: 'minute' },
    rejectShare: 0,
    defects: [
      { id: `${id}Bent`, name: 'bent', weight: 3 },
      { id: `${id}Dirty`, name: 'dirty', weight: 1 },
    ],
    wearHours: 100,
    service: { everyHours: 1e6, minutes: 10 },
    setupMinutes: 2,
    readings: [],
    faults: [],
    ...changes,
  }
}

const material = (id: string) => ({ id, name: id, unit: 'piece', pieces: 1 })

export function testTemplate(changes: Partial<Template> = {}): Template {
  return {
    id: 'test',
    version: 1,
    name: 'Test',
    materials: ['raw', 'cut', 'done'].map(material),
    machines: [testMachine('first', 'raw', 'cut'), testMachine('second', 'cut', 'done')],
    buffers: [{ material: 'cut', capacity: 20, normal: 8, restart: 2 }],
    bottleneck: 'first',
    shifts: [{ name: 'day', start: 0, minutes: 1440, breaks: [] }],
    products: [
      { id: 'red', name: 'red', margin: 10 },
      { id: 'blue', name: 'blue', margin: 20 },
    ],
    orderSizes: [100],
    shiftTarget: 1000,
    alarms: {
      readingMinutes: 2,
      stoppedMinutes: 2,
      rejectShare: 0.05,
      rejectMinutes: 15,
      calmMinutes: 5,
    },
    reasons: [{ id: 'other', name: 'other' }],
    crewResponseMinutes: [1, 2],
    ...changes,
  }
}

export const overheating = {
  readings: [
    {
      id: 'heat',
      name: 'heat',
      unit: 'degrees',
      digits: 0,
      normal: 100,
      scatter: 1,
      atRest: 20,
      settleMinutes: 1,
      high: 120,
    },
  ],
  faults: [
    {
      id: 'overheat',
      name: 'overheat',
      kind: 'drift',
      reading: 'heat',
      towards: 'high',
      perMinute: 1,
      defect: 'firstDirty',
      rejectsAtLimit: 0.5,
      everyHours: 1e9,
      repairMinutes: [5, 5],
    },
    { id: 'snap', name: 'snap', kind: 'sudden', everyHours: 1e9, repairMinutes: [5, 5] },
  ],
} satisfies Partial<MachineTemplate>
