import type { Template } from '@/engine/template'

/**
 * Circuit boards: components are placed on the board and soldered in an oven. A camera
 * inspects the joints, a tester switches the board on, and good boards go into trays.
 *
 * Every number is a demo value. "Assumption" means chosen to be believable, not measured.
 * Solder paste: SAC305 melts at 217 to 220 °C, and ovens usually peak near 245 °C.
 *
 * The line is balanced around the placer: 240 boards/h = 4 boards/min.
 * Its mistakes are only found later, by the camera and the tester.
 */
export const electronics: Template = {
  id: 'electronics',
  version: 1,
  name: 'factory.electronics.name',

  materials: [
    { id: 'bare', name: 'factory.electronics.material.bare', unit: 'unit.board', pieces: 1 },
    { id: 'placed', name: 'factory.electronics.material.placed', unit: 'unit.board', pieces: 1 },
    {
      id: 'soldered',
      name: 'factory.electronics.material.soldered',
      unit: 'unit.board',
      pieces: 1,
    },
    {
      id: 'inspected',
      name: 'factory.electronics.material.inspected',
      unit: 'unit.board',
      pieces: 1,
    },
    { id: 'tested', name: 'factory.electronics.material.tested', unit: 'unit.board', pieces: 1 },
    { id: 'packed', name: 'factory.electronics.material.packed', unit: 'unit.board', pieces: 1 },
  ],

  machines: [
    {
      id: 'placer',
      name: 'factory.electronics.machine.placer',
      kind: 'discrete',
      takes: [{ material: 'bare', pieces: 1 }],
      makes: { material: 'placed', pieces: 1 },
      speed: { amount: 240, unit: 'unit.boardsPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.003, // Assumption: boards that arrive bent
      defects: [{ id: 'bentBoard', name: 'factory.electronics.defect.bentBoard', weight: 1 }],
      setupMinutes: 15, // Assumption: other component reels
      wearHours: 350, // Assumption
      service: { everyHours: 140, minutes: 30 }, // Assumption: cleaning nozzles and feeders
      readings: [
        {
          id: 'vacuum',
          name: 'factory.electronics.reading.vacuum',
          unit: 'unit.kilopascal',
          digits: 0,
          normal: 80, // Assumption: suction that holds a component
          scatter: 1, // Assumption
          atRest: 80, // The pump keeps running
          settleMinutes: 1,
          warnLow: 70, // Assumption: halfway
          low: 60, // Assumption: below this components fall off
        },
      ],
      faults: [
        {
          id: 'cloggedNozzle',
          name: 'factory.electronics.fault.cloggedNozzle',
          kind: 'drift',
          reading: 'vacuum',
          towards: 'low',
          perMinute: 0.4, // Assumption: about 50 minutes from normal to the limit
          defect: 'wrongComponent', // Found by the camera
          rejectsAtLimit: 0.25, // Assumption
          everyHours: 40, // Assumption
          repairMinutes: [8, 20], // Assumption
        },
        {
          id: 'reelRunsOut',
          name: 'factory.electronics.fault.reelRunsOut',
          kind: 'supply',
          lasts: 1100, // Assumption: a reel lasts four to five hours
          repairMinutes: [2, 5], // Assumption
        },
        {
          id: 'boardJam',
          name: 'factory.electronics.fault.boardJam',
          kind: 'sudden',
          everyHours: 45, // Assumption
          repairMinutes: [4, 12], // Assumption
        },
      ],
    },
    {
      id: 'solderer',
      name: 'factory.electronics.machine.solderer',
      kind: 'discrete',
      takes: [{ material: 'placed', pieces: 1 }],
      makes: { material: 'soldered', pieces: 1 },
      speed: { amount: 275, unit: 'unit.boardsPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.002, // Assumption
      defects: [
        { id: 'scorchedBoard', name: 'factory.electronics.defect.scorchedBoard', weight: 1 },
      ],
      setupMinutes: 6, // Assumption: another temperature profile
      wearHours: 500, // Assumption
      service: { everyHours: 200, minutes: 35 }, // Assumption: removing old flux
      readings: [
        {
          id: 'solderTemperature',
          name: 'factory.electronics.reading.solderTemperature',
          unit: 'unit.celsius',
          digits: 0,
          normal: 245, // See above
          scatter: 1, // Assumption
          atRest: 240, // Assumption: the oven stays hot during a stop
          settleMinutes: 5, // Assumption
          warnLow: 235, // Assumption: about halfway
          low: 225, // Just above the melting point
        },
      ],
      faults: [
        {
          id: 'coldOven',
          name: 'factory.electronics.fault.coldOven',
          kind: 'drift',
          reading: 'solderTemperature',
          towards: 'low',
          perMinute: 0.4, // Assumption
          defect: 'badSolder', // Found by the camera
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 50, // Assumption
          repairMinutes: [10, 25], // Assumption
        },
        {
          id: 'conveyorJam',
          name: 'factory.electronics.fault.conveyorJam',
          kind: 'sudden',
          everyHours: 60, // Assumption
          repairMinutes: [5, 15], // Assumption
        },
      ],
    },
    {
      id: 'camera',
      name: 'factory.electronics.machine.camera',
      kind: 'inspection',
      takes: [{ material: 'soldered', pieces: 1 }],
      makes: { material: 'inspected', pieces: 1 },
      speed: { amount: 290, unit: 'unit.boardsPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.014, // Assumption
      defects: [
        { id: 'badSolder', name: 'factory.electronics.defect.badSolder', weight: 3 },
        { id: 'wrongComponent', name: 'factory.electronics.defect.wrongComponent', weight: 2 },
      ],
      setupMinutes: 3, // Assumption: another inspection program
      wearHours: 700, // Assumption
      service: { everyHours: 260, minutes: 15 }, // Assumption: cleaning and adjusting
      readings: [
        {
          id: 'brightness',
          name: 'factory.electronics.reading.brightness',
          unit: 'unit.percent',
          digits: 0,
          normal: 95, // Assumption
          scatter: 1, // Assumption
          atRest: 95, // The lamp stays on
          settleMinutes: 1,
          warnLow: 82, // Assumption: about halfway
          low: 70, // Assumption: too dark to see a joint
        },
      ],
      faults: [
        {
          id: 'dimLamp',
          name: 'factory.electronics.fault.dimLamp',
          kind: 'drift',
          reading: 'brightness',
          towards: 'low',
          perMinute: 0.5, // Assumption
          defect: 'badSolder', // In the dark, good joints look bad
          rejectsAtLimit: 0.2, // Assumption
          everyHours: 90, // Assumption
          repairMinutes: [4, 10], // Assumption
        },
      ],
    },
    {
      id: 'tester',
      name: 'factory.electronics.machine.tester',
      kind: 'inspection',
      takes: [{ material: 'inspected', pieces: 1 }],
      makes: { material: 'tested', pieces: 1 },
      speed: { amount: 270, unit: 'unit.boardsPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.012, // Assumption
      defects: [
        { id: 'shortCircuit', name: 'factory.electronics.defect.shortCircuit', weight: 2 },
        { id: 'noContact', name: 'factory.electronics.defect.noContact', weight: 1 },
      ],
      setupMinutes: 5, // Assumption: another test plate
      wearHours: 300, // Assumption: test pins wear quickly
      service: { everyHours: 120, minutes: 25 }, // Assumption: new pins
      readings: [
        {
          id: 'resistance',
          name: 'factory.electronics.reading.resistance',
          unit: 'unit.milliohm',
          digits: 0,
          normal: 40, // Assumption
          scatter: 2, // Assumption
          atRest: 40, // It keeps showing the last board
          settleMinutes: 1,
          warnHigh: 70, // Assumption: halfway
          high: 100, // Assumption
        },
      ],
      faults: [
        {
          id: 'wornPins',
          name: 'factory.electronics.fault.wornPins',
          kind: 'drift',
          reading: 'resistance',
          towards: 'high',
          perMinute: 1.1, // Assumption
          defect: 'noContact',
          rejectsAtLimit: 0.3, // Assumption
          everyHours: 60, // Assumption
          repairMinutes: [8, 18], // Assumption
        },
        {
          id: 'testerDown',
          name: 'factory.electronics.fault.testerDown',
          kind: 'sudden',
          everyHours: 28, // Assumption
          repairMinutes: [8, 25], // Assumption
        },
      ],
    },
    {
      id: 'trayer',
      name: 'factory.electronics.machine.trayer',
      kind: 'discrete',
      takes: [{ material: 'tested', pieces: 1 }],
      makes: { material: 'packed', pieces: 1 },
      speed: { amount: 300, unit: 'unit.boardsPerHour', pieces: 1, per: 'hour' }, // Assumption
      rejectShare: 0.002, // Assumption
      defects: [
        { id: 'scratchedBoard', name: 'factory.electronics.defect.scratchedBoard', weight: 1 },
      ],
      setupMinutes: 2, // Assumption: another tray
      wearHours: 600, // Assumption
      service: { everyHours: 220, minutes: 20 }, // Assumption
      readings: [
        {
          id: 'grip',
          name: 'factory.electronics.reading.grip',
          unit: 'unit.bar',
          digits: 1,
          normal: 5, // Assumption
          scatter: 0.05, // Assumption
          atRest: 5.2, // Assumption
          settleMinutes: 0.5, // Assumption
        },
      ],
      faults: [
        {
          id: 'traysRunOut',
          name: 'factory.electronics.fault.traysRunOut',
          kind: 'supply',
          lasts: 1500, // Assumption: about one shift
          repairMinutes: [2, 5], // Assumption
        },
        {
          id: 'gripperJam',
          name: 'factory.electronics.fault.gripperJam',
          kind: 'sudden',
          everyHours: 45, // Assumption
          repairMinutes: [4, 12], // Assumption
        },
      ],
    },
  ],

  // Assumptions: racks between the machines that hold a few minutes of boards.
  buffers: [
    { material: 'placed', capacity: 60, normal: 24, restart: 5 },
    { material: 'soldered', capacity: 60, normal: 22, restart: 5 },
    { material: 'inspected', capacity: 70, normal: 24, restart: 5 },
    { material: 'tested', capacity: 60, normal: 20, restart: 5 },
  ],

  bottleneck: 'placer',

  shifts: [
    { name: 'shift.morning', start: 7 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
    { name: 'shift.evening', start: 15 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
  ],

  // Margins are assumptions, per board.
  products: [
    { id: 'lamp', name: 'factory.electronics.product.lamp', margin: 6000 },
    { id: 'charger', name: 'factory.electronics.product.charger', margin: 9000 },
    { id: 'sensor', name: 'factory.electronics.product.sensor', margin: 14000 },
  ],
  orderSizes: [700, 1000, 500, 1200], // Assumption: two to five hours each
  shiftTarget: 1450, // Assumption: about 85% of 7.5 hours at full speed

  alarms: {
    readingMinutes: 2,
    stoppedMinutes: 2,
    rejectShare: 0.08, // Higher than elsewhere, because boards come one at a time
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
