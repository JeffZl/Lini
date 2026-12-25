import type { Template } from '@/engine/template'

/**
 * Soft drinks in 600 ml bottles: the bottles are rinsed, filled,
 * capped and labelled, then packed 24 to a carton.
 *
 * Every number is a demo value. "Assumption" means chosen to be believable, not measured.
 *
 * The line is balanced around the filler, and the other machines are a little faster, so
 * they can catch up after a stop:
 * 12,000 bottles/h = 200 bottles/min = 500 cartons/h.
 */
export const drinks: Template = {
  id: 'drinks',
  version: 2,
  name: 'factory.drinks.name',

  materials: [
    { id: 'empty', name: 'factory.drinks.material.empty', unit: 'unit.bottle', pieces: 1 },
    { id: 'clean', name: 'factory.drinks.material.clean', unit: 'unit.bottle', pieces: 1 },
    { id: 'filled', name: 'factory.drinks.material.filled', unit: 'unit.bottle', pieces: 1 },
    { id: 'capped', name: 'factory.drinks.material.capped', unit: 'unit.bottle', pieces: 1 },
    { id: 'labeled', name: 'factory.drinks.material.labeled', unit: 'unit.bottle', pieces: 1 },
    { id: 'cartons', name: 'factory.drinks.material.cartons', unit: 'unit.carton', pieces: 1 },
  ],

  machines: [
    {
      id: 'washer',
      name: 'factory.drinks.machine.washer',
      kind: 'discrete',
      takes: [{ material: 'empty', pieces: 1 }],
      makes: { material: 'clean', pieces: 1 },
      speed: { amount: 235, unit: 'unit.bottlesPerMinute', pieces: 1, per: 'minute' }, // Assumption
      rejectShare: 0.004, // Assumption: chipped or dirty bottles
      setupMinutes: 2, // Assumption: water needs no change, only a check
      defects: [
        { id: 'dirtyBottle', name: 'factory.drinks.defect.dirtyBottle', weight: 2 },
        { id: 'chippedBottle', name: 'factory.drinks.defect.chippedBottle', weight: 3 },
      ],
      wearHours: 700, // Assumption
      service: { everyHours: 240, minutes: 30 }, // Assumption: cleaning the nozzles
      readings: [
        {
          id: 'waterPressure',
          name: 'factory.drinks.reading.waterPressure',
          unit: 'unit.bar',
          digits: 1,
          normal: 3, // Assumption
          scatter: 0.05, // Assumption
          atRest: 0,
          settleMinutes: 0.5, // Assumption
          warnLow: 2.6, // Assumption: halfway
          low: 2.2, // Assumption: below this bottles are not rinsed clean
        },
      ],
      faults: [
        {
          id: 'lowPressure',
          name: 'factory.drinks.fault.lowPressure',
          kind: 'drift',
          reading: 'waterPressure',
          towards: 'low',
          perMinute: 0.016, // Assumption: about 50 minutes from normal to the limit
          defect: 'dirtyBottle',
          rejectsAtLimit: 0.15, // Assumption
          everyHours: 90, // Assumption
          repairMinutes: [8, 20], // Assumption
        },
        {
          id: 'washerJam',
          name: 'factory.drinks.fault.washerJam',
          kind: 'sudden',
          everyHours: 45, // Assumption
          repairMinutes: [3, 9], // Assumption
        },
      ],
    },
    {
      id: 'filler',
      name: 'factory.drinks.machine.filler',
      kind: 'discrete',
      takes: [{ material: 'clean', pieces: 1 }],
      makes: { material: 'filled', pieces: 1 },
      // Assumption: a small rotary filler. Large ones pass 60,000 bottles an hour.
      speed: { amount: 200, unit: 'unit.bottlesPerMinute', pieces: 1, per: 'minute' },
      rejectShare: 0.006, // Assumption
      setupMinutes: 14, // Assumption: rinsing out the old flavour
      defects: [
        { id: 'lowFill', name: 'factory.drinks.defect.lowFill', weight: 3 },
        { id: 'spilledDrink', name: 'factory.drinks.defect.spilledDrink', weight: 1 },
      ],
      wearHours: 400, // Assumption
      service: { everyHours: 140, minutes: 35 }, // Assumption: new valve seals
      readings: [
        {
          id: 'fillVolume',
          name: 'factory.drinks.reading.fillVolume',
          unit: 'unit.millilitre',
          digits: 0,
          normal: 600, // The size printed on the bottle
          scatter: 1.5, // Assumption
          atRest: 600, // The scale keeps showing the bottle it last saw
          settleMinutes: 1,
          warnLow: 591, // Assumption: a little over halfway
          low: 582, // Assumption: 3% short of the label
        },
        {
          id: 'drinkTemperature',
          name: 'factory.drinks.reading.drinkTemperature',
          unit: 'unit.celsius',
          digits: 1,
          normal: 4, // Assumption: filled cold, so it does not foam
          scatter: 0.2, // Assumption
          atRest: 6, // Assumption
          settleMinutes: 5, // Assumption
          warnHigh: 8, // Assumption: halfway
          high: 12, // Assumption
        },
      ],
      faults: [
        {
          id: 'underfill',
          name: 'factory.drinks.fault.underfill',
          kind: 'drift',
          reading: 'fillVolume',
          towards: 'low',
          perMinute: 0.35, // Assumption: about 50 minutes from normal to the limit
          defect: 'lowFill',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 45, // Assumption
          repairMinutes: [10, 25], // Assumption
        },
        {
          id: 'foaming',
          name: 'factory.drinks.fault.foaming',
          kind: 'drift',
          reading: 'drinkTemperature',
          towards: 'high',
          perMinute: 0.15, // Assumption: a little under an hour
          defect: 'spilledDrink',
          rejectsAtLimit: 0.2, // Assumption
          everyHours: 80, // Assumption
          repairMinutes: [12, 30], // Assumption
        },
        {
          id: 'bottleJam',
          name: 'factory.drinks.fault.bottleJam',
          kind: 'sudden',
          everyHours: 25, // Assumption
          repairMinutes: [3, 10], // Assumption
        },
      ],
    },
    {
      id: 'capper',
      name: 'factory.drinks.machine.capper',
      kind: 'discrete',
      takes: [{ material: 'filled', pieces: 1 }],
      makes: { material: 'capped', pieces: 1 },
      speed: { amount: 225, unit: 'unit.bottlesPerMinute', pieces: 1, per: 'minute' }, // Assumption
      rejectShare: 0.003, // Assumption
      setupMinutes: 3, // Assumption: another cap color
      defects: [
        { id: 'looseCap', name: 'factory.drinks.defect.looseCap', weight: 2 },
        { id: 'crookedCap', name: 'factory.drinks.defect.crookedCap', weight: 1 },
      ],
      wearHours: 500, // Assumption
      service: { everyHours: 180, minutes: 25 }, // Assumption: new clutches
      readings: [
        {
          id: 'torque',
          name: 'factory.drinks.reading.torque',
          unit: 'unit.newtonMetre',
          digits: 2,
          normal: 1.8, // Assumption
          scatter: 0.04, // Assumption
          atRest: 1.8, // The sensor keeps showing the cap it last closed
          settleMinutes: 0.5, // Assumption
          warnLow: 1.5, // Assumption: halfway
          low: 1.2, // Assumption: below this caps leak
        },
      ],
      faults: [
        {
          id: 'looseCaps',
          name: 'factory.drinks.fault.looseCaps',
          kind: 'drift',
          reading: 'torque',
          towards: 'low',
          perMinute: 0.013, // Assumption
          defect: 'looseCap',
          rejectsAtLimit: 0.25, // Assumption
          everyHours: 70, // Assumption
          repairMinutes: [6, 15], // Assumption
        },
        {
          id: 'capsRunOut',
          name: 'factory.drinks.fault.capsRunOut',
          kind: 'supply',
          lasts: 90_000, // Assumption: a hopper lasts one shift
          repairMinutes: [2, 5], // Assumption
        },
      ],
    },
    {
      id: 'labeler',
      name: 'factory.drinks.machine.labeler',
      kind: 'discrete',
      takes: [{ material: 'capped', pieces: 1 }],
      makes: { material: 'labeled', pieces: 1 },
      speed: { amount: 235, unit: 'unit.bottlesPerMinute', pieces: 1, per: 'minute' }, // Assumption
      rejectShare: 0.005, // Assumption
      setupMinutes: 5, // Assumption: another label roll
      defects: [
        { id: 'looseLabel', name: 'factory.drinks.defect.looseLabel', weight: 1 },
        { id: 'crookedLabel', name: 'factory.drinks.defect.crookedLabel', weight: 3 },
      ],
      wearHours: 400, // Assumption
      service: { everyHours: 150, minutes: 20 }, // Assumption: a clean glue pan
      readings: [
        {
          id: 'glueTemperature',
          name: 'factory.drinks.reading.glueTemperature',
          unit: 'unit.celsius',
          digits: 0,
          normal: 150, // Assumption: hot glue
          scatter: 0.8, // Assumption
          atRest: 146, // Assumption
          settleMinutes: 4, // Assumption
          warnLow: 143, // Assumption: about halfway, and below its value at rest
          low: 136, // Assumption: below this labels come off
        },
      ],
      faults: [
        {
          id: 'coldGlue',
          name: 'factory.drinks.fault.coldGlue',
          kind: 'drift',
          reading: 'glueTemperature',
          towards: 'low',
          perMinute: 0.3, // Assumption
          defect: 'looseLabel',
          rejectsAtLimit: 0.25, // Assumption
          everyHours: 70, // Assumption
          repairMinutes: [8, 18], // Assumption
        },
        {
          id: 'labelsRunOut',
          name: 'factory.drinks.fault.labelsRunOut',
          kind: 'supply',
          lasts: 40_000, // Assumption: a roll lasts a little over three hours
          repairMinutes: [3, 6], // Assumption
        },
      ],
    },
    {
      id: 'cartoner',
      name: 'factory.drinks.machine.cartoner',
      kind: 'discrete',
      takes: [{ material: 'labeled', pieces: 24 }],
      makes: { material: 'cartons', pieces: 1 },
      speed: { amount: 600, unit: 'unit.cartonsPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.002, // Assumption
      setupMinutes: 3, // Assumption: another carton print
      defects: [
        { id: 'crushedCarton', name: 'factory.drinks.defect.crushedCarton', weight: 3 },
        { id: 'missingBottle', name: 'factory.drinks.defect.missingBottle', weight: 1 },
      ],
      wearHours: 600, // Assumption
      service: { everyHours: 200, minutes: 25 }, // Assumption: oiling and new belts
      readings: [
        {
          id: 'airPressure',
          name: 'factory.drinks.reading.airPressure',
          unit: 'unit.bar',
          digits: 1,
          normal: 6, // Assumption: common for compressed air
          scatter: 0.08, // Assumption
          atRest: 6.3, // Assumption
          settleMinutes: 1, // Assumption
        },
      ],
      faults: [
        {
          id: 'cartonJam',
          name: 'factory.drinks.fault.cartonJam',
          kind: 'sudden',
          everyHours: 30, // Assumption
          repairMinutes: [4, 12], // Assumption
        },
        {
          id: 'cartonsRunOut',
          name: 'factory.drinks.fault.cartonsRunOut',
          kind: 'supply',
          lasts: 1800, // Assumption: a pallet of flat cartons
          repairMinutes: [2, 5], // Assumption
        },
      ],
    },
  ],

  // Assumptions: conveyors that hold a few minutes of bottles, so a stop travels fast.
  buffers: [
    { material: 'clean', capacity: 1800, normal: 900, restart: 200 },
    { material: 'filled', capacity: 1200, normal: 400, restart: 100 },
    { material: 'capped', capacity: 1600, normal: 500, restart: 100 },
    { material: 'labeled', capacity: 2000, normal: 600, restart: 120 },
  ],

  bottleneck: 'filler',

  shifts: [
    { name: 'shift.morning', start: 7 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
    { name: 'shift.evening', start: 15 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
  ],

  // Margins are assumptions, per carton of 24 bottles.
  products: [
    { id: 'tea', name: 'factory.drinks.product.tea', margin: 9000 },
    { id: 'orange', name: 'factory.drinks.product.orange', margin: 10_500 },
    { id: 'water', name: 'factory.drinks.product.water', margin: 6000 },
  ],
  orderSizes: [1500, 2000, 1000, 2500], // Assumption: two to five hours each
  shiftTarget: 3200, // Assumption: about 85% of 7.5 hours at full speed

  alarms: {
    readingMinutes: 2,
    stoppedMinutes: 2,
    rejectShare: 0.05,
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

  crewResponseMinutes: [1, 5], // Assumption
}
