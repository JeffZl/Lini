import type { Template } from '@/engine/template'

/**
 * Printed carrier bags: resin is blown into film, printed, cut and sealed, then packed.
 *
 * Every number is a demo value. "Assumption" means chosen to be believable, not measured.
 * Film data sheet: FM LDPE 2420H
 * https://fmplastics.nl/wp-content/uploads/2017/04/FM-LDPE-2420H.pdf
 *
 * The line is balanced around the extruder:
 * 180 kg/h = 1 roll/min = 400 bags/min = 240 packs/h.
 */
export const plastic: Template = {
  id: 'plastic',
  version: 3,
  name: 'factory.plastic.name',

  materials: [
    { id: 'resin', name: 'factory.plastic.material.resin', unit: 'unit.kilogram', pieces: 1000 },
    // Counted in grams. Assumption: 3 kg rolls. Real ones are far heavier, but with small
    // ones a problem reaches the next machine in minutes instead of hours.
    { id: 'film', name: 'factory.plastic.material.film', unit: 'unit.roll', pieces: 3000 },
    { id: 'printed', name: 'factory.plastic.material.printed', unit: 'unit.roll', pieces: 3000 },
    { id: 'bags', name: 'factory.plastic.material.bags', unit: 'unit.bag', pieces: 1 },
    { id: 'packs', name: 'factory.plastic.material.packs', unit: 'unit.pack', pieces: 1 },
  ],

  machines: [
    {
      id: 'extruder',
      name: 'factory.plastic.machine.extruder',
      kind: 'continuous',
      takes: [{ material: 'resin', pieces: 1 }],
      makes: { material: 'film', pieces: 1 },
      // Assumption: a mid-size blown film line.
      speed: { amount: 180, unit: 'unit.kilogramsPerHour', pieces: 1000, per: 'hour' },
      rejectShare: 0.01, // Assumption
      setupMinutes: 10, // Assumption: purging the old color
      defects: [
        { id: 'burntFilm', name: 'factory.plastic.defect.burntFilm', weight: 3 },
        { id: 'unevenThickness', name: 'factory.plastic.defect.unevenThickness', weight: 2 },
      ],
      wearHours: 400, // Assumption
      service: { everyHours: 160, minutes: 40 }, // Assumption: cleaning the screw and die
      readings: [
        {
          id: 'temperature',
          name: 'factory.plastic.reading.meltTemperature',
          unit: 'unit.celsius',
          digits: 0,
          normal: 180, // Data sheet: its sample film was blown at 180 °C
          scatter: 0.8, // Assumption
          atRest: 172, // Assumption: the heaters stay on during a short stop
          settleMinutes: 6, // Assumption
          warnHigh: 190, // Assumption: halfway
          high: 200, // Data sheet: the top of its 160 to 200 °C range
        },
        {
          id: 'thickness',
          name: 'factory.plastic.reading.thickness',
          unit: 'unit.micrometre',
          digits: 1,
          normal: 30, // Assumption, inside the data sheet's 20 to 100 µm
          scatter: 0.4, // Assumption
          atRest: 30, // The gauge keeps showing the film it last saw
          settleMinutes: 1,
          warnHigh: 32, // Assumption: halfway
          high: 34, // Assumption
        },
      ],
      faults: [
        {
          id: 'overheat',
          name: 'factory.plastic.fault.overheat',
          kind: 'drift',
          reading: 'temperature',
          towards: 'high',
          perMinute: 0.4, // Assumption: about 50 minutes from normal to the limit
          defect: 'burntFilm',
          rejectsAtLimit: 0.12, // Assumption
          everyHours: 40, // Assumption
          repairMinutes: [15, 35], // Assumption
        },
        {
          id: 'unevenFilm',
          name: 'factory.plastic.fault.unevenFilm',
          kind: 'drift',
          reading: 'thickness',
          towards: 'high',
          perMinute: 0.06, // Assumption: a little over an hour from normal to the limit
          defect: 'unevenThickness',
          rejectsAtLimit: 0.25, // Assumption
          everyHours: 50, // Assumption
          repairMinutes: [10, 25], // Assumption
        },
      ],
    },
    {
      id: 'printer',
      name: 'factory.plastic.machine.printer',
      kind: 'continuous',
      takes: [{ material: 'film', pieces: 1 }],
      makes: { material: 'printed', pieces: 1 },
      // Assumption. A metre of 45 cm wide, double, 30 µm film weighs about 25 g.
      speed: { amount: 130, unit: 'unit.metresPerMinute', pieces: 25, per: 'minute' },
      rejectShare: 0.008, // Assumption
      setupMinutes: 12, // Assumption: another ink and plate
      defects: [
        { id: 'shiftedPrint', name: 'factory.plastic.defect.shiftedPrint', weight: 2 },
        { id: 'smudgedInk', name: 'factory.plastic.defect.smudgedInk', weight: 3 },
      ],
      wearHours: 500, // Assumption
      service: { everyHours: 200, minutes: 30 }, // Assumption: new rollers and blades
      readings: [
        {
          id: 'tension',
          name: 'factory.plastic.reading.tension',
          unit: 'unit.newton',
          digits: 0,
          normal: 84, // Assumption
          scatter: 1.5, // Assumption
          atRest: 0,
          settleMinutes: 0.5, // Assumption
          warnLow: 72, // Assumption: halfway
          low: 60, // Assumption
        },
      ],
      faults: [
        {
          id: 'slackFilm',
          name: 'factory.plastic.fault.slackFilm',
          kind: 'drift',
          reading: 'tension',
          towards: 'low',
          perMinute: 0.5, // Assumption
          defect: 'shiftedPrint',
          rejectsAtLimit: 0.15, // Assumption
          everyHours: 60, // Assumption
          repairMinutes: [8, 20], // Assumption
        },
        {
          id: 'filmBreak',
          name: 'factory.plastic.fault.filmBreak',
          kind: 'sudden',
          everyHours: 45, // Assumption
          repairMinutes: [6, 15], // Assumption
        },
      ],
    },
    {
      id: 'cutter',
      name: 'factory.plastic.machine.cutter',
      kind: 'discrete',
      // Two bags side by side. A 30 by 45 cm bag of 30 µm film weighs about 7.5 g.
      takes: [{ material: 'printed', pieces: 15 }],
      makes: { material: 'bags', pieces: 2 },
      speed: { amount: 430, unit: 'unit.bagsPerMinute', pieces: 1, per: 'minute' }, // Assumption
      rejectShare: 0.012, // Assumption
      setupMinutes: 4, // Assumption: checking size and seal
      defects: [
        { id: 'openSeal', name: 'factory.plastic.defect.openSeal', weight: 3 },
        { id: 'crookedCut', name: 'factory.plastic.defect.crookedCut', weight: 2 },
      ],
      wearHours: 250, // Assumption: blades wear quickly
      service: { everyHours: 90, minutes: 25 }, // Assumption: sharp blades and a clean seal bar
      readings: [
        {
          id: 'sealTemperature',
          name: 'factory.plastic.reading.sealTemperature',
          unit: 'unit.celsius',
          digits: 0,
          normal: 143, // Assumption
          scatter: 0.8, // Assumption
          atRest: 138, // Assumption
          settleMinutes: 4, // Assumption
          warnLow: 135.5, // Assumption: halfway, and below its value at rest
          low: 128, // Assumption: below this the seals open
        },
      ],
      faults: [
        {
          id: 'coldSeal',
          name: 'factory.plastic.fault.coldSeal',
          kind: 'drift',
          reading: 'sealTemperature',
          towards: 'low',
          perMinute: 0.35, // Assumption
          defect: 'openSeal',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 60, // Assumption
          repairMinutes: [8, 20], // Assumption
        },
        {
          id: 'bladeJam',
          name: 'factory.plastic.fault.bladeJam',
          kind: 'sudden',
          everyHours: 30, // Assumption
          repairMinutes: [10, 30], // Assumption
        },
      ],
    },
    {
      id: 'packer',
      name: 'factory.plastic.machine.packer',
      kind: 'discrete',
      takes: [{ material: 'bags', pieces: 100 }],
      makes: { material: 'packs', pieces: 1 },
      speed: { amount: 260, unit: 'unit.packsPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.003, // Assumption
      setupMinutes: 2, // Assumption: another label
      defects: [
        { id: 'wrongCount', name: 'factory.plastic.defect.wrongCount', weight: 1 },
        { id: 'tornWrap', name: 'factory.plastic.defect.tornWrap', weight: 2 },
      ],
      wearHours: 600, // Assumption
      service: { everyHours: 220, minutes: 20 }, // Assumption: oiling and new belts
      readings: [
        {
          id: 'power',
          name: 'factory.plastic.reading.power',
          unit: 'unit.kilowatt',
          digits: 1,
          normal: 3.2, // Assumption
          scatter: 0.15, // Assumption
          atRest: 0.4, // Assumption
          settleMinutes: 0.2, // Assumption
        },
      ],
      faults: [
        {
          id: 'wrapRunsOut',
          name: 'factory.plastic.fault.wrapRunsOut',
          kind: 'supply',
          lasts: 1000, // Assumption: one roll of wrap covers a little over four hours
          repairMinutes: [3, 6], // Assumption
        },
        {
          id: 'packJam',
          name: 'factory.plastic.fault.packJam',
          kind: 'sudden',
          everyHours: 40, // Assumption
          repairMinutes: [4, 12], // Assumption
        },
      ],
    },
  ],

  // Assumptions: enough to hide a short stop, but not a long one.
  buffers: [
    { material: 'film', capacity: 20, normal: 8, restart: 1 },
    { material: 'printed', capacity: 12, normal: 5, restart: 1 },
    { material: 'bags', capacity: 4000, normal: 1600, restart: 400 },
  ],

  bottleneck: 'extruder',

  shifts: [
    { name: 'shift.morning', start: 7 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
    { name: 'shift.evening', start: 15 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
  ],

  // Margins are assumptions, per pack of 100 bags.
  products: [
    { id: 'plain', name: 'factory.plastic.product.plain', margin: 1800 },
    { id: 'striped', name: 'factory.plastic.product.striped', margin: 2000 },
    { id: 'logo', name: 'factory.plastic.product.logo', margin: 2600 },
  ],
  orderSizes: [720, 960, 480, 1200], // Assumption: two to five hours each
  shiftTarget: 1500, // Assumption: about 85% of 7.5 hours at full speed

  // Tried on 120 simulated days: no false alarms, and most drifts are seen 20 minutes ahead.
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

  crewResponseMinutes: [2, 8], // Assumption
}
