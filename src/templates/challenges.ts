import type { Challenge } from '@/model/challenge'

/**
 * One challenge for each factory. The goals are balanced with simulated players in
 * tests/challenges.test.ts: quick repairs reach them, and doing nothing does not.
 */
export const challenges: readonly Challenge[] = [
  {
    id: 'rushOrder',
    factoryId: 'plastic',
    seed: 7,
    goal: { kind: 'order', productId: 'logo', quantity: 600 },
    par: { output: 1500, oee: 0.85, cost: 1_500_000 },
    problems: [
      { minute: 45, machineId: 'cutter', faultId: 'bladeJam' },
      { minute: 150, machineId: 'printer', faultId: 'filmBreak' },
      { minute: 290, machineId: 'extruder', faultId: 'overheat' },
      { minute: 390, machineId: 'packer', faultId: 'packJam' },
    ],
  },
  {
    id: 'bottleneck',
    factoryId: 'drinks',
    seed: 7,
    goal: { kind: 'oee', least: 0.75 },
    par: { output: 3300, oee: 0.88, cost: 12_000_000 },
    problems: [
      { minute: 40, machineId: 'filler', faultId: 'bottleJam' },
      { minute: 120, machineId: 'labeler', faultId: 'labelsRunOut' },
      { minute: 200, machineId: 'filler', faultId: 'foaming' },
      { minute: 310, machineId: 'cartoner', faultId: 'cartonJam' },
      { minute: 400, machineId: 'filler', faultId: 'bottleJam' },
    ],
  },
  {
    id: 'hotOven',
    factoryId: 'food',
    seed: 4,
    goal: { kind: 'output', least: 6500 },
    par: { output: 7500, oee: 0.85, cost: 5_000_000 },
    problems: [
      { minute: 50, machineId: 'oven', faultId: 'ovenTooHot' },
      { minute: 170, machineId: 'mixer', faultId: 'lateBatch' },
      { minute: 280, machineId: 'cooler', faultId: 'beltSlips' },
      { minute: 370, machineId: 'oven', faultId: 'ovenTooCold' },
    ],
  },
  {
    id: 'shortStaffed',
    factoryId: 'garment',
    seed: 4,
    goal: { kind: 'output', least: 680 },
    par: { output: 760, oee: 0.85, cost: 2_500_000 },
    problems: [
      { minute: 20, machineId: 'sewing', faultId: 'missingOperator' },
      { minute: 35, machineId: 'sewing', faultId: 'missingOperator' },
      { minute: 60, machineId: 'sewing', faultId: 'needleBreaks' },
      { minute: 140, machineId: 'sewing', faultId: 'compressorFails' },
      { minute: 210, machineId: 'sewing', faultId: 'missingOperator' },
      { minute: 300, machineId: 'cutter', faultId: 'fabricFold' },
      { minute: 390, machineId: 'sewing', faultId: 'needleBreaks' },
    ],
  },
  {
    id: 'twoBranches',
    factoryId: 'furniture',
    seed: 7,
    goal: { kind: 'cost', most: 1_200_000 },
    par: { output: 275, oee: 0.92, cost: 4_000_000 },
    problems: [
      { minute: 40, machineId: 'legSaw', faultId: 'beamStuck' },
      { minute: 130, machineId: 'sander', faultId: 'beltTears' },
      { minute: 220, machineId: 'driller', faultId: 'drillBreaks' },
      { minute: 330, machineId: 'painter', faultId: 'paintRunsOut' },
      { minute: 400, machineId: 'topSaw', faultId: 'boardStuck' },
    ],
  },
  {
    id: 'badBoards',
    factoryId: 'electronics',
    seed: 4,
    goal: { kind: 'order', productId: 'sensor', quantity: 700 },
    par: { output: 1550, oee: 0.9, cost: 6_000_000 },
    problems: [
      { minute: 45, machineId: 'placer', faultId: 'cloggedNozzle' },
      { minute: 160, machineId: 'tester', faultId: 'testerDown' },
      { minute: 270, machineId: 'solderer', faultId: 'conveyorJam' },
      { minute: 380, machineId: 'placer', faultId: 'boardJam' },
    ],
  },
]

export const findChallenge = (id: string) => challenges.find((challenge) => challenge.id === id)
