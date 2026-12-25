import type { Template } from '@/engine/template'

/**
 * Biscuits: dough is mixed in batches, rolled and cut, baked in trays, cooled on a belt,
 * then packed in 200 g packs that pass a metal detector.
 *
 * Every number is a demo value. "Assumption" means chosen to be believable, not measured.
 *
 * The line is balanced around the oven: 300 kg of dough an hour loses a fifth of its
 * weight as steam and becomes 240 kg of biscuits, or 1,200 packs.
 */
export const food: Template = {
  id: 'food',
  version: 1,
  name: 'factory.food.name',

  // Weights are counted in grams.
  materials: [
    {
      id: 'ingredients',
      name: 'factory.food.material.ingredients',
      unit: 'unit.kilogram',
      pieces: 1000,
    },
    { id: 'dough', name: 'factory.food.material.dough', unit: 'unit.kilogram', pieces: 1000 },
    { id: 'formed', name: 'factory.food.material.formed', unit: 'unit.kilogram', pieces: 1000 },
    { id: 'baked', name: 'factory.food.material.baked', unit: 'unit.kilogram', pieces: 1000 },
    { id: 'cooled', name: 'factory.food.material.cooled', unit: 'unit.kilogram', pieces: 1000 },
    { id: 'packs', name: 'factory.food.material.packs', unit: 'unit.pack', pieces: 1 },
  ],

  machines: [
    {
      id: 'mixer',
      name: 'factory.food.machine.mixer',
      kind: 'batch',
      takes: [{ material: 'ingredients', pieces: 40_000 }],
      makes: { material: 'dough', pieces: 40_000 },
      speed: { amount: 335, unit: 'unit.kilogramsPerHour', pieces: 1000, per: 'hour' }, // Assumption: 40 kg in 7 minutes
      rejectShare: 0.004, // Assumption: dough left in the bowl
      defects: [
        { id: 'lumpyDough', name: 'factory.food.defect.lumpyDough', weight: 1 },
        { id: 'dryDough', name: 'factory.food.defect.dryDough', weight: 1 },
      ],
      setupMinutes: 12, // Assumption: washing the bowl
      wearHours: 500, // Assumption
      service: { everyHours: 180, minutes: 30 }, // Assumption
      readings: [
        {
          id: 'mixerPower',
          name: 'factory.food.reading.mixerPower',
          unit: 'unit.kilowatt',
          digits: 1,
          normal: 7.5, // Assumption
          scatter: 0.2, // Assumption
          atRest: 0.3, // Assumption
          settleMinutes: 0.3, // Assumption
          warnHigh: 9.2, // Assumption: halfway
          high: 11, // Assumption
        },
      ],
      faults: [
        {
          id: 'stiffDough',
          name: 'factory.food.fault.stiffDough',
          kind: 'drift',
          reading: 'mixerPower',
          towards: 'high',
          perMinute: 0.07, // Assumption: about 50 minutes from normal to the limit
          defect: 'dryDough',
          rejectsAtLimit: 0.35, // Assumption
          everyHours: 36, // Assumption
          repairMinutes: [6, 15], // Assumption
        },
        {
          id: 'lateBatch',
          name: 'factory.food.fault.lateBatch',
          kind: 'sudden',
          everyHours: 15, // Assumption: weighing the ingredients took too long
          repairMinutes: [8, 20], // Assumption
        },
      ],
    },
    {
      id: 'former',
      name: 'factory.food.machine.former',
      kind: 'continuous',
      takes: [{ material: 'dough', pieces: 1 }],
      makes: { material: 'formed', pieces: 1 },
      speed: { amount: 340, unit: 'unit.kilogramsPerHour', pieces: 1000, per: 'hour' }, // Assumption
      rejectShare: 0.008, // Assumption
      defects: [
        { id: 'misshapen', name: 'factory.food.defect.misshapen', weight: 3 },
        { id: 'tornSheet', name: 'factory.food.defect.tornSheet', weight: 1 },
      ],
      setupMinutes: 8, // Assumption: another cutter
      wearHours: 350, // Assumption
      service: { everyHours: 140, minutes: 25 }, // Assumption: new scrapers
      readings: [
        {
          id: 'sheetThickness',
          name: 'factory.food.reading.sheetThickness',
          unit: 'unit.millimetre',
          digits: 1,
          normal: 4, // Assumption
          scatter: 0.05, // Assumption
          atRest: 4, // The gauge keeps showing the sheet it last saw
          settleMinutes: 1,
          warnHigh: 4.5, // Assumption: halfway
          high: 5, // Assumption
        },
      ],
      faults: [
        {
          id: 'thickSheet',
          name: 'factory.food.fault.thickSheet',
          kind: 'drift',
          reading: 'sheetThickness',
          towards: 'high',
          perMinute: 0.02, // Assumption
          defect: 'misshapen',
          rejectsAtLimit: 0.2, // Assumption
          everyHours: 33, // Assumption
          repairMinutes: [6, 16], // Assumption
        },
        {
          id: 'stickyCutter',
          name: 'factory.food.fault.stickyCutter',
          kind: 'sudden',
          everyHours: 21, // Assumption
          repairMinutes: [4, 12], // Assumption
        },
      ],
    },
    {
      id: 'oven',
      name: 'factory.food.machine.oven',
      kind: 'batch',
      // Trays of 20 kg every 4 minutes. A fifth of the weight leaves as steam.
      takes: [{ material: 'formed', pieces: 20_000 }],
      makes: { material: 'baked', pieces: 16_000 },
      speed: { amount: 240, unit: 'unit.kilogramsPerHour', pieces: 1000, per: 'hour' }, // Assumption
      rejectShare: 0.01, // Assumption
      defects: [
        { id: 'burnt', name: 'factory.food.defect.burnt', weight: 3 },
        { id: 'underbaked', name: 'factory.food.defect.underbaked', weight: 2 },
      ],
      setupMinutes: 10, // Assumption: another temperature
      wearHours: 600, // Assumption
      service: { everyHours: 200, minutes: 40 }, // Assumption: burners and fans
      readings: [
        {
          id: 'ovenTemperature',
          name: 'factory.food.reading.ovenTemperature',
          unit: 'unit.celsius',
          digits: 0,
          normal: 190, // Assumption: common for biscuits
          scatter: 1, // Assumption
          atRest: 184, // Assumption: it stays hot during a stop
          settleMinutes: 6, // Assumption
          warnLow: 177, // Assumption: about halfway, and below its value at rest
          low: 165, // Assumption
          warnHigh: 202, // Assumption: about halfway
          high: 215, // Assumption
        },
      ],
      faults: [
        {
          id: 'ovenTooHot',
          name: 'factory.food.fault.ovenTooHot',
          kind: 'drift',
          reading: 'ovenTemperature',
          towards: 'high',
          perMinute: 0.5, // Assumption: about 50 minutes from normal to the limit
          defect: 'burnt',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 36, // Assumption
          repairMinutes: [10, 25], // Assumption
        },
        {
          id: 'ovenTooCold',
          name: 'factory.food.fault.ovenTooCold',
          kind: 'drift',
          reading: 'ovenTemperature',
          towards: 'low',
          perMinute: 0.5, // Assumption
          defect: 'underbaked',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 36, // Assumption
          repairMinutes: [10, 25], // Assumption
        },
      ],
    },
    {
      id: 'cooler',
      name: 'factory.food.machine.cooler',
      kind: 'continuous',
      takes: [{ material: 'baked', pieces: 1 }],
      makes: { material: 'cooled', pieces: 1 },
      speed: { amount: 285, unit: 'unit.kilogramsPerHour', pieces: 1000, per: 'hour' }, // Assumption
      rejectShare: 0.005, // Assumption
      defects: [
        { id: 'broken', name: 'factory.food.defect.broken', weight: 3 },
        { id: 'softBiscuit', name: 'factory.food.defect.softBiscuit', weight: 1 },
      ],
      setupMinutes: 2, // Assumption: brushing off crumbs
      wearHours: 700, // Assumption
      service: { everyHours: 240, minutes: 20 }, // Assumption
      readings: [
        {
          id: 'exitTemperature',
          name: 'factory.food.reading.exitTemperature',
          unit: 'unit.celsius',
          digits: 0,
          normal: 28, // Assumption: cool enough to pack
          scatter: 0.6, // Assumption
          atRest: 27, // Assumption
          settleMinutes: 3, // Assumption
          warnHigh: 34, // Assumption: halfway
          high: 40, // Assumption: warm biscuits turn soft in the pack
        },
      ],
      faults: [
        {
          id: 'weakFan',
          name: 'factory.food.fault.weakFan',
          kind: 'drift',
          reading: 'exitTemperature',
          towards: 'high',
          perMinute: 0.25, // Assumption
          defect: 'softBiscuit',
          rejectsAtLimit: 0.2, // Assumption
          everyHours: 48, // Assumption
          repairMinutes: [8, 20], // Assumption
        },
        {
          id: 'beltSlips',
          name: 'factory.food.fault.beltSlips',
          kind: 'sudden',
          everyHours: 36, // Assumption
          repairMinutes: [5, 15], // Assumption
        },
      ],
    },
    {
      id: 'wrapper',
      name: 'factory.food.machine.wrapper',
      kind: 'discrete',
      takes: [{ material: 'cooled', pieces: 200 }],
      makes: { material: 'packs', pieces: 1 },
      speed: { amount: 1450, unit: 'unit.packsPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.006, // Assumption
      defects: [
        { id: 'metalFound', name: 'factory.food.defect.metalFound', weight: 1 },
        { id: 'wrongWeight', name: 'factory.food.defect.wrongWeight', weight: 3 },
      ],
      setupMinutes: 4, // Assumption: another wrapper roll
      wearHours: 450, // Assumption
      service: { everyHours: 160, minutes: 20 }, // Assumption
      readings: [
        {
          id: 'metalSignal',
          name: 'factory.food.reading.metalSignal',
          unit: 'unit.percent',
          digits: 0,
          normal: 8, // Assumption: of the level at which a pack is rejected
          scatter: 2, // Assumption
          atRest: 2, // Assumption
          settleMinutes: 0.5, // Assumption
          warnHigh: 50, // Assumption: about halfway
          high: 100,
        },
      ],
      faults: [
        {
          id: 'metalInPacks',
          name: 'factory.food.fault.metalInPacks',
          kind: 'drift',
          reading: 'metalSignal',
          towards: 'high',
          perMinute: 2, // Assumption: a worn part sheds more and more
          defect: 'metalFound',
          rejectsAtLimit: 0.35, // Assumption
          everyHours: 54, // Assumption
          repairMinutes: [10, 25], // Assumption
        },
        {
          id: 'wrapperRunsOut',
          name: 'factory.food.fault.wrapperRunsOut',
          kind: 'supply',
          lasts: 6000, // Assumption: about five hours
          repairMinutes: [3, 6], // Assumption
        },
      ],
    },
  ],

  // Assumptions: more dough waits than elsewhere, because it arrives 40 kg at a time.
  buffers: [
    { material: 'dough', capacity: 200, normal: 95, restart: 42 },
    { material: 'formed', capacity: 110, normal: 55, restart: 21 },
    { material: 'baked', capacity: 96, normal: 40, restart: 17 },
    { material: 'cooled', capacity: 70, normal: 25, restart: 5 },
  ],

  bottleneck: 'oven',

  shifts: [
    { name: 'shift.morning', start: 7 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
    { name: 'shift.evening', start: 15 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
  ],

  // Margins are assumptions, per pack of 200 g.
  products: [
    { id: 'butter', name: 'factory.food.product.butter', margin: 1500 },
    { id: 'coconut', name: 'factory.food.product.coconut', margin: 1300 },
    { id: 'chocolate', name: 'factory.food.product.chocolate', margin: 1900 },
  ],
  orderSizes: [3600, 5000, 2600, 6000], // Assumption: two to five hours each
  shiftTarget: 7200, // Assumption: about 80% of 7.5 hours at full speed

  alarms: {
    readingMinutes: 2,
    stoppedMinutes: 2,
    rejectShare: 0.06,
    rejectMinutes: 15,
    calmMinutes: 5,
  },

  reasons: [
    { id: 'powerCut', name: 'reason.powerCut' },
    { id: 'lateMaterial', name: 'reason.lateMaterial' },
    { id: 'operatorAway', name: 'reason.operatorAway' },
    { id: 'cleaning', name: 'reason.cleaning' },
    { id: 'other', name: 'reason.other' },
  ],

  crewResponseMinutes: [2, 8], // Assumption
}
