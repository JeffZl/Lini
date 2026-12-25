import type { Template } from '@/engine/template'

/**
 * T-shirts: fabric is cut in layers, sewn at twelve stations side by side, then trimmed
 * and pressed, inspected by hand, and packed.
 *
 * Every number is a demo value. "Assumption" means chosen to be believable, not measured.
 *
 * The line is balanced around sewing: a basic t-shirt takes one person about 6 minutes,
 * so twelve stations make 120 an hour. Loose stitches are only noticed at inspection.
 */
export const garment: Template = {
  id: 'garment',
  version: 1,
  name: 'factory.garment.name',

  materials: [
    { id: 'fabric', name: 'factory.garment.material.fabric', unit: 'unit.metre', pieces: 100 },
    { id: 'cutPieces', name: 'factory.garment.material.cutPieces', unit: 'unit.piece', pieces: 1 },
    { id: 'sewn', name: 'factory.garment.material.sewn', unit: 'unit.piece', pieces: 1 },
    { id: 'finished', name: 'factory.garment.material.finished', unit: 'unit.piece', pieces: 1 },
    { id: 'approved', name: 'factory.garment.material.approved', unit: 'unit.piece', pieces: 1 },
    { id: 'packed', name: 'factory.garment.material.packed', unit: 'unit.piece', pieces: 1 },
  ],

  machines: [
    {
      id: 'cutter',
      name: 'factory.garment.machine.cutter',
      kind: 'batch',
      // 12 layers at once, each 1.2 m of fabric.
      takes: [{ material: 'fabric', pieces: 1440 }],
      makes: { material: 'cutPieces', pieces: 12 },
      speed: { amount: 130, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.006, // Assumption
      defects: [
        { id: 'unevenCut', name: 'factory.garment.defect.unevenCut', weight: 2 },
        { id: 'fabricHole', name: 'factory.garment.defect.fabricHole', weight: 1 },
      ],
      setupMinutes: 10, // Assumption: another pattern
      wearHours: 350, // Assumption
      service: { everyHours: 130, minutes: 20 }, // Assumption: a new blade
      readings: [
        {
          id: 'bladePower',
          name: 'factory.garment.reading.bladePower',
          unit: 'unit.kilowatt',
          digits: 2,
          normal: 0.9, // Assumption
          scatter: 0.02, // Assumption
          atRest: 0.05, // Assumption
          settleMinutes: 0.3, // Assumption
          warnHigh: 1.2, // Assumption: about halfway
          high: 1.5, // Assumption
        },
      ],
      faults: [
        {
          id: 'dullKnife',
          name: 'factory.garment.fault.dullKnife',
          kind: 'drift',
          reading: 'bladePower',
          towards: 'high',
          perMinute: 0.012, // Assumption
          defect: 'unevenCut',
          rejectsAtLimit: 0.2, // Assumption
          everyHours: 34, // Assumption
          repairMinutes: [6, 15], // Assumption
        },
        {
          id: 'fabricFold',
          name: 'factory.garment.fault.fabricFold',
          kind: 'sudden',
          everyHours: 25, // Assumption
          repairMinutes: [4, 12], // Assumption
        },
      ],
    },
    {
      id: 'sewing',
      name: 'factory.garment.machine.sewing',
      kind: 'discrete',
      takes: [{ material: 'cutPieces', pieces: 1 }],
      makes: { material: 'sewn', pieces: 1 },
      stations: 12, // Assumption
      speed: { amount: 120, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption: 10 for each station
      rejectShare: 0.006, // Assumption
      defects: [
        { id: 'tornFabric', name: 'factory.garment.defect.tornFabric', weight: 1 },
        { id: 'oilStain', name: 'factory.garment.defect.oilStain', weight: 1 },
      ],
      setupMinutes: 12, // Assumption: other thread
      wearHours: 300, // Assumption
      service: { everyHours: 110, minutes: 30 }, // Assumption: cleaning and oiling
      readings: [
        {
          id: 'threadTension',
          name: 'factory.garment.reading.threadTension',
          unit: 'unit.centinewton',
          digits: 0,
          normal: 120, // Assumption: the average of all stations
          scatter: 2, // Assumption
          atRest: 120, // It keeps showing the last value
          settleMinutes: 1, // Assumption
          warnLow: 95, // Assumption: about halfway
          low: 70, // Assumption
        },
      ],
      faults: [
        {
          id: 'needleBreaks',
          name: 'factory.garment.fault.needleBreaks',
          kind: 'sudden',
          stops: 'station',
          everyHours: 6, // Assumption
          repairMinutes: [4, 10], // Assumption
        },
        {
          id: 'missingOperator',
          name: 'factory.garment.fault.missingOperator',
          kind: 'sudden',
          stops: 'station',
          needs: 'operator',
          everyHours: 14, // Assumption
          repairMinutes: [10, 25], // Assumption
        },
        {
          id: 'looseThread',
          name: 'factory.garment.fault.looseThread',
          kind: 'drift',
          reading: 'threadTension',
          towards: 'low',
          perMinute: 0.9, // Assumption
          defect: 'looseStitch', // Found at inspection
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 31, // Assumption
          repairMinutes: [8, 20], // Assumption
        },
        {
          id: 'compressorFails',
          name: 'factory.garment.fault.compressorFails',
          kind: 'sudden',
          everyHours: 43, // Assumption
          repairMinutes: [8, 25], // Assumption
        },
      ],
    },
    {
      id: 'finisher',
      name: 'factory.garment.machine.finisher',
      kind: 'discrete',
      takes: [{ material: 'sewn', pieces: 1 }],
      makes: { material: 'finished', pieces: 1 },
      speed: { amount: 138, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.004, // Assumption
      defects: [
        { id: 'scorched', name: 'factory.garment.defect.scorched', weight: 1 },
        { id: 'shinyFabric', name: 'factory.garment.defect.shinyFabric', weight: 1 },
      ],
      setupMinutes: 4, // Assumption: another iron temperature
      wearHours: 450, // Assumption
      service: { everyHours: 170, minutes: 20 }, // Assumption: removing scale
      readings: [
        {
          id: 'ironTemperature',
          name: 'factory.garment.reading.ironTemperature',
          unit: 'unit.celsius',
          digits: 0,
          normal: 150, // Assumption: common for cotton
          scatter: 1, // Assumption
          atRest: 147, // Assumption
          settleMinutes: 4, // Assumption
          warnHigh: 168, // Assumption: about halfway
          high: 185, // Assumption
        },
      ],
      faults: [
        {
          id: 'ironTooHot',
          name: 'factory.garment.fault.ironTooHot',
          kind: 'drift',
          reading: 'ironTemperature',
          towards: 'high',
          perMinute: 0.7, // Assumption
          defect: 'scorched',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 37, // Assumption
          repairMinutes: [6, 16], // Assumption
        },
        {
          id: 'steamLeak',
          name: 'factory.garment.fault.steamLeak',
          kind: 'sudden',
          everyHours: 31, // Assumption
          repairMinutes: [6, 18], // Assumption
        },
      ],
    },
    {
      id: 'inspector',
      name: 'factory.garment.machine.inspector',
      kind: 'inspection',
      takes: [{ material: 'finished', pieces: 1 }],
      makes: { material: 'approved', pieces: 1 },
      speed: { amount: 145, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.018, // Assumption
      defects: [
        { id: 'looseStitch', name: 'factory.garment.defect.looseStitch', weight: 3 },
        { id: 'wrongSize', name: 'factory.garment.defect.wrongSize', weight: 2 },
        { id: 'stain', name: 'factory.garment.defect.stain', weight: 1 },
      ],
      setupMinutes: 2, // Assumption: another size chart
      wearHours: 700, // Assumption
      service: { everyHours: 240, minutes: 15 }, // Assumption: new lamps
      readings: [
        {
          id: 'tableLight',
          name: 'factory.garment.reading.tableLight',
          unit: 'unit.lux',
          digits: 0,
          normal: 1000, // Assumption: common for inspecting clothes
          scatter: 10, // Assumption
          atRest: 1000, // The lamps stay on
          settleMinutes: 1, // Assumption
          warnLow: 800, // Assumption: about halfway
          low: 600, // Assumption
        },
      ],
      faults: [
        {
          id: 'dimLight',
          name: 'factory.garment.fault.dimLight',
          kind: 'drift',
          reading: 'tableLight',
          towards: 'low',
          perMinute: 8, // Assumption
          defect: 'stain', // In poor light, clean shirts are turned down too
          rejectsAtLimit: 0.15, // Assumption
          everyHours: 56, // Assumption
          repairMinutes: [4, 10], // Assumption
        },
        {
          id: 'sizeMix',
          name: 'factory.garment.fault.sizeMix',
          kind: 'sudden',
          everyHours: 22, // Assumption
          repairMinutes: [6, 15], // Assumption
        },
      ],
    },
    {
      id: 'bagger',
      name: 'factory.garment.machine.bagger',
      kind: 'discrete',
      takes: [{ material: 'approved', pieces: 1 }],
      makes: { material: 'packed', pieces: 1 },
      speed: { amount: 150, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.003, // Assumption
      defects: [
        { id: 'tornBag', name: 'factory.garment.defect.tornBag', weight: 1 },
        { id: 'wrongLabel', name: 'factory.garment.defect.wrongLabel', weight: 1 },
      ],
      setupMinutes: 3, // Assumption: other bags
      wearHours: 500, // Assumption
      service: { everyHours: 190, minutes: 15 }, // Assumption: new rollers
      readings: [
        {
          id: 'bagSeal',
          name: 'factory.garment.reading.bagSeal',
          unit: 'unit.celsius',
          digits: 0,
          normal: 130, // Assumption
          scatter: 1, // Assumption
          atRest: 127, // Assumption
          settleMinutes: 3, // Assumption
        },
      ],
      faults: [
        {
          id: 'bagsRunOut',
          name: 'factory.garment.fault.bagsRunOut',
          kind: 'supply',
          lasts: 800, // Assumption: about one shift
          repairMinutes: [2, 5], // Assumption
        },
        {
          id: 'baggerJam',
          name: 'factory.garment.fault.baggerJam',
          kind: 'sudden',
          everyHours: 28, // Assumption
          repairMinutes: [4, 12], // Assumption
        },
      ],
    },
  ],

  // Assumptions: racks and trolleys. The first one is large, because pieces are cut 12 at a time.
  buffers: [
    { material: 'cutPieces', capacity: 90, normal: 45, restart: 13 },
    { material: 'sewn', capacity: 36, normal: 15, restart: 4 },
    { material: 'finished', capacity: 36, normal: 15, restart: 4 },
    { material: 'approved', capacity: 36, normal: 14, restart: 4 },
  ],

  bottleneck: 'sewing',

  shifts: [
    { name: 'shift.morning', start: 7 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
    { name: 'shift.evening', start: 15 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
  ],

  // Margins are assumptions, per shirt.
  products: [
    { id: 'plainShirt', name: 'factory.garment.product.plainShirt', margin: 9000 },
    { id: 'longSleeve', name: 'factory.garment.product.longSleeve', margin: 13000 },
    { id: 'printShirt', name: 'factory.garment.product.printShirt', margin: 16000 },
  ],
  orderSizes: [350, 500, 250, 600], // Assumption: two to five hours each
  shiftTarget: 720, // Assumption: about 80% of 7.5 hours at full speed

  alarms: {
    readingMinutes: 2,
    stoppedMinutes: 2,
    rejectShare: 0.08,
    rejectMinutes: 25,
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
