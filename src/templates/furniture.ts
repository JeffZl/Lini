import type { Template } from '@/engine/template'

/**
 * Tables: the tops are cut, sanded and painted. The legs are cut and drilled on their own
 * branch. Both meet at assembly, which needs one top and four legs, and are packed.
 *
 * Every number is a demo value. "Assumption" means chosen to be believable, not measured.
 *
 * The line is balanced around painting: 40 tops an hour. When one branch stops, assembly
 * runs out of its parts, and then the other branch fills up and has to wait as well.
 */
export const furniture: Template = {
  id: 'furniture',
  version: 1,
  name: 'factory.furniture.name',

  materials: [
    { id: 'boards', name: 'factory.furniture.material.boards', unit: 'unit.sheet', pieces: 1 },
    { id: 'cutTops', name: 'factory.furniture.material.cutTops', unit: 'unit.piece', pieces: 1 },
    {
      id: 'sandedTops',
      name: 'factory.furniture.material.sandedTops',
      unit: 'unit.piece',
      pieces: 1,
    },
    {
      id: 'paintedTops',
      name: 'factory.furniture.material.paintedTops',
      unit: 'unit.piece',
      pieces: 1,
    },
    { id: 'timber', name: 'factory.furniture.material.timber', unit: 'unit.beam', pieces: 1 },
    { id: 'cutLegs', name: 'factory.furniture.material.cutLegs', unit: 'unit.piece', pieces: 1 },
    {
      id: 'drilledLegs',
      name: 'factory.furniture.material.drilledLegs',
      unit: 'unit.piece',
      pieces: 1,
    },
    { id: 'tables', name: 'factory.furniture.material.tables', unit: 'unit.table', pieces: 1 },
    {
      id: 'packedTables',
      name: 'factory.furniture.material.packedTables',
      unit: 'unit.table',
      pieces: 1,
    },
  ],

  machines: [
    {
      id: 'topSaw',
      name: 'factory.furniture.machine.topSaw',
      kind: 'discrete',
      // One sheet gives two table tops.
      takes: [{ material: 'boards', pieces: 1 }],
      makes: { material: 'cutTops', pieces: 2 },
      speed: { amount: 50, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.008, // Assumption
      defects: [
        { id: 'chippedEdge', name: 'factory.furniture.defect.chippedEdge', weight: 2 },
        { id: 'wrongLength', name: 'factory.furniture.defect.wrongLength', weight: 1 },
      ],
      setupMinutes: 8, // Assumption: another size
      wearHours: 350, // Assumption
      service: { everyHours: 130, minutes: 25 }, // Assumption: a sharp blade
      readings: [
        {
          id: 'sawPower',
          name: 'factory.furniture.reading.sawPower',
          unit: 'unit.kilowatt',
          digits: 1,
          normal: 4, // Assumption
          scatter: 0.1, // Assumption
          atRest: 0.2, // Assumption
          settleMinutes: 0.3, // Assumption
          warnHigh: 5.5, // Assumption: about halfway
          high: 7, // Assumption
        },
      ],
      faults: [
        {
          id: 'dullBlade',
          name: 'factory.furniture.fault.dullBlade',
          kind: 'drift',
          reading: 'sawPower',
          towards: 'high',
          perMinute: 0.05, // Assumption
          defect: 'chippedEdge',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 35, // Assumption
          repairMinutes: [8, 20], // Assumption
        },
        {
          id: 'boardStuck',
          name: 'factory.furniture.fault.boardStuck',
          kind: 'sudden',
          everyHours: 31, // Assumption
          repairMinutes: [4, 14], // Assumption
        },
      ],
    },
    {
      id: 'sander',
      name: 'factory.furniture.machine.sander',
      kind: 'discrete',
      takes: [{ material: 'cutTops', pieces: 1 }],
      makes: { material: 'sandedTops', pieces: 1 },
      speed: { amount: 46, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.006, // Assumption
      defects: [
        { id: 'sandedThrough', name: 'factory.furniture.defect.sandedThrough', weight: 1 },
        { id: 'scratches', name: 'factory.furniture.defect.scratches', weight: 2 },
      ],
      setupMinutes: 4, // Assumption: another height
      wearHours: 350, // Assumption
      service: { everyHours: 130, minutes: 20 }, // Assumption: new belts
      readings: [
        {
          id: 'dustPressure',
          name: 'factory.furniture.reading.dustPressure',
          unit: 'unit.pascal',
          digits: 0,
          normal: 1500, // Assumption: suction that removes the dust
          scatter: 20, // Assumption
          atRest: 0, // The fan stops with the machine
          settleMinutes: 0.5, // Assumption
          warnLow: 1150, // Assumption: about halfway
          low: 800, // Assumption
        },
      ],
      faults: [
        {
          id: 'fullFilter',
          name: 'factory.furniture.fault.fullFilter',
          kind: 'drift',
          reading: 'dustPressure',
          towards: 'low',
          perMinute: 13, // Assumption
          defect: 'scratches',
          rejectsAtLimit: 0.25, // Assumption
          everyHours: 42, // Assumption
          repairMinutes: [6, 15], // Assumption
        },
        {
          id: 'beltTears',
          name: 'factory.furniture.fault.beltTears',
          kind: 'sudden',
          everyHours: 28, // Assumption
          repairMinutes: [5, 15], // Assumption
        },
      ],
    },
    {
      id: 'painter',
      name: 'factory.furniture.machine.painter',
      kind: 'discrete',
      takes: [{ material: 'sandedTops', pieces: 1 }],
      makes: { material: 'paintedTops', pieces: 1 },
      speed: { amount: 40, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.015, // Assumption
      defects: [
        { id: 'paintRuns', name: 'factory.furniture.defect.paintRuns', weight: 3 },
        { id: 'dustInPaint', name: 'factory.furniture.defect.dustInPaint', weight: 2 },
      ],
      setupMinutes: 15, // Assumption: another color
      wearHours: 400, // Assumption
      service: { everyHours: 150, minutes: 40 }, // Assumption: cleaning the nozzles
      readings: [
        {
          id: 'paintPressure',
          name: 'factory.furniture.reading.paintPressure',
          unit: 'unit.bar',
          digits: 1,
          normal: 3, // Assumption
          scatter: 0.05, // Assumption
          atRest: 3.1, // Assumption
          settleMinutes: 1, // Assumption
          warnHigh: 3.9, // Assumption: about halfway
          high: 4.8, // Assumption
        },
      ],
      faults: [
        {
          id: 'paintDefects',
          name: 'factory.furniture.fault.paintDefects',
          kind: 'drift',
          reading: 'paintPressure',
          towards: 'high',
          perMinute: 0.035, // Assumption
          defect: 'paintRuns',
          rejectsAtLimit: 0.35, // Assumption
          everyHours: 31, // Assumption
          repairMinutes: [10, 25], // Assumption
        },
        {
          id: 'paintRunsOut',
          name: 'factory.furniture.fault.paintRunsOut',
          kind: 'supply',
          lasts: 260, // Assumption: about one shift
          repairMinutes: [4, 9], // Assumption
        },
      ],
    },
    {
      id: 'legSaw',
      name: 'factory.furniture.machine.legSaw',
      kind: 'discrete',
      // One beam gives four legs.
      takes: [{ material: 'timber', pieces: 1 }],
      makes: { material: 'cutLegs', pieces: 4 },
      speed: { amount: 200, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.008, // Assumption
      defects: [
        { id: 'splitLeg', name: 'factory.furniture.defect.splitLeg', weight: 1 },
        { id: 'shortLeg', name: 'factory.furniture.defect.shortLeg', weight: 1 },
      ],
      setupMinutes: 5, // Assumption: another length
      wearHours: 350, // Assumption
      service: { everyHours: 130, minutes: 20 }, // Assumption: a sharp blade
      readings: [
        {
          id: 'legSawPower',
          name: 'factory.furniture.reading.legSawPower',
          unit: 'unit.kilowatt',
          digits: 1,
          normal: 2.5, // Assumption
          scatter: 0.08, // Assumption
          atRest: 0.2, // Assumption
          settleMinutes: 0.3, // Assumption
          warnHigh: 3.5, // Assumption: about halfway
          high: 4.5, // Assumption
        },
      ],
      faults: [
        {
          id: 'dullLegBlade',
          name: 'factory.furniture.fault.dullLegBlade',
          kind: 'drift',
          reading: 'legSawPower',
          towards: 'high',
          perMinute: 0.035, // Assumption
          defect: 'splitLeg',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 42, // Assumption
          repairMinutes: [6, 16], // Assumption
        },
        {
          id: 'beamStuck',
          name: 'factory.furniture.fault.beamStuck',
          kind: 'sudden',
          everyHours: 35, // Assumption
          repairMinutes: [4, 12], // Assumption
        },
      ],
    },
    {
      id: 'driller',
      name: 'factory.furniture.machine.driller',
      kind: 'discrete',
      takes: [{ material: 'cutLegs', pieces: 1 }],
      makes: { material: 'drilledLegs', pieces: 1 },
      speed: { amount: 190, unit: 'unit.piecesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.006, // Assumption
      defects: [{ id: 'crookedHole', name: 'factory.furniture.defect.crookedHole', weight: 1 }],
      setupMinutes: 4, // Assumption: other holes
      wearHours: 400, // Assumption
      service: { everyHours: 150, minutes: 15 }, // Assumption: new drill bits
      readings: [
        {
          id: 'drillPower',
          name: 'factory.furniture.reading.drillPower',
          unit: 'unit.kilowatt',
          digits: 2,
          normal: 0.75, // Assumption
          scatter: 0.02, // Assumption
          atRest: 0.05, // Assumption
          settleMinutes: 0.3, // Assumption
          warnHigh: 1, // Assumption: about halfway
          high: 1.25, // Assumption
        },
      ],
      faults: [
        {
          id: 'bluntDrill',
          name: 'factory.furniture.fault.bluntDrill',
          kind: 'drift',
          reading: 'drillPower',
          towards: 'high',
          perMinute: 0.009, // Assumption
          defect: 'crookedHole',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 49, // Assumption
          repairMinutes: [5, 12], // Assumption
        },
        {
          id: 'drillBreaks',
          name: 'factory.furniture.fault.drillBreaks',
          kind: 'sudden',
          everyHours: 21, // Assumption
          repairMinutes: [6, 20], // Assumption
        },
      ],
    },
    {
      id: 'assembler',
      name: 'factory.furniture.machine.assembler',
      kind: 'assembly',
      takes: [
        { material: 'paintedTops', pieces: 1 },
        { material: 'drilledLegs', pieces: 4 },
      ],
      makes: { material: 'tables', pieces: 1 },
      speed: { amount: 45, unit: 'unit.tablesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.004, // Assumption
      defects: [
        { id: 'wobbly', name: 'factory.furniture.defect.wobbly', weight: 2 },
        { id: 'dented', name: 'factory.furniture.defect.dented', weight: 1 },
      ],
      setupMinutes: 5, // Assumption: other fittings
      wearHours: 500, // Assumption
      service: { everyHours: 180, minutes: 25 }, // Assumption: adjusting the press
      readings: [
        {
          id: 'screwTorque',
          name: 'factory.furniture.reading.screwTorque',
          unit: 'unit.newtonMetre',
          digits: 1,
          normal: 6, // Assumption
          scatter: 0.1, // Assumption
          atRest: 6, // It keeps showing the last screw
          settleMinutes: 0.5, // Assumption
          warnLow: 4.7, // Assumption: about halfway
          low: 3.5, // Assumption
        },
      ],
      faults: [
        {
          id: 'looseScrews',
          name: 'factory.furniture.fault.looseScrews',
          kind: 'drift',
          reading: 'screwTorque',
          towards: 'low',
          perMinute: 0.05, // Assumption
          defect: 'wobbly',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 42, // Assumption
          repairMinutes: [5, 15], // Assumption
        },
        {
          id: 'screwsRunOut',
          name: 'factory.furniture.fault.screwsRunOut',
          kind: 'supply',
          lasts: 220, // Assumption: about six hours
          repairMinutes: [2, 6], // Assumption
        },
      ],
    },
    {
      id: 'wrapper',
      name: 'factory.furniture.machine.wrapper',
      kind: 'discrete',
      takes: [{ material: 'tables', pieces: 1 }],
      makes: { material: 'packedTables', pieces: 1 },
      speed: { amount: 50, unit: 'unit.tablesPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.002, // Assumption
      defects: [{ id: 'crushedCorner', name: 'factory.furniture.defect.crushedCorner', weight: 1 }],
      setupMinutes: 3, // Assumption: other cartons
      wearHours: 600, // Assumption
      service: { everyHours: 220, minutes: 20 }, // Assumption: new rollers
      readings: [
        {
          id: 'wrapForce',
          name: 'factory.furniture.reading.wrapForce',
          unit: 'unit.newton',
          digits: 0,
          normal: 90, // Assumption
          scatter: 2, // Assumption
          atRest: 0, // Assumption
          settleMinutes: 0.3, // Assumption
        },
      ],
      faults: [
        {
          id: 'boxesRunOut',
          name: 'factory.furniture.fault.boxesRunOut',
          kind: 'supply',
          lasts: 300, // Assumption: about one shift
          repairMinutes: [2, 6], // Assumption
        },
        {
          id: 'wrapperJam',
          name: 'factory.furniture.fault.wrapperJam',
          kind: 'sudden',
          everyHours: 35, // Assumption
          repairMinutes: [4, 12], // Assumption
        },
      ],
    },
  ],

  // Assumptions: stacks between the machines. Legs are counted one by one, four for each table.
  buffers: [
    { material: 'cutTops', capacity: 22, normal: 8, restart: 5 },
    { material: 'sandedTops', capacity: 17, normal: 7, restart: 2 },
    { material: 'paintedTops', capacity: 17, normal: 7, restart: 2 },
    { material: 'cutLegs', capacity: 76, normal: 30, restart: 9 },
    { material: 'drilledLegs', capacity: 76, normal: 30, restart: 9 },
    { material: 'tables', capacity: 16, normal: 6, restart: 2 },
  ],

  bottleneck: 'painter',

  shifts: [
    { name: 'shift.morning', start: 7 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
    { name: 'shift.evening', start: 15 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
  ],

  // Margins are assumptions, per table.
  products: [
    { id: 'sideTable', name: 'factory.furniture.product.sideTable', margin: 35000 },
    { id: 'desk', name: 'factory.furniture.product.desk', margin: 60000 },
    { id: 'diningTable', name: 'factory.furniture.product.diningTable', margin: 95000 },
  ],
  orderSizes: [110, 160, 90, 200], // Assumption: two to five hours each
  shiftTarget: 240, // Assumption: about 80% of 7.5 hours at full speed

  alarms: {
    readingMinutes: 2,
    stoppedMinutes: 2,
    rejectShare: 0.12,
    rejectMinutes: 40,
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
