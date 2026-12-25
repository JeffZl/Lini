import { at, isPlanned, type Line } from '@/engine/line'
import { outputOf, suppliersOf } from '@/engine/template'
import { shiftAt, workDoneAt } from '@/engine/shifts'
import type { Rules } from '@/monitoring/rules'

/** Tells monitoring what an engineer would enter about this factory, and nothing more. */
export function rulesFor(line: Line): Rules {
  const { template } = line
  const last = line.machines.length - 1

  /** Finished units one good piece from each machine becomes, with normal rejects on the way. */
  const unitsPerPiece = line.machines.map(() => 1 / (outputOf(template, last)?.pieces ?? 1))
  for (let row = last - 1; row >= 0; row--) {
    const { to } = at(line.machines, row)
    const { inputs, makes, template: follower } = at(line.machines, to)
    const pieces = inputs.find(({ from }) => from === row)?.pieces ?? 1
    unitsPerPiece[row] = (at(unitsPerPiece, to) * makes * (1 - follower.rejectShare)) / pieces
  }
  const bottleneck = template.machines.findIndex(({ id }) => id === template.bottleneck)
  const slowest = at(line.machines, bottleneck)

  return {
    machines: line.machines.map(({ template: machine, to, stations, holds, makes }, row) => ({
      id: machine.id,
      before: suppliersOf(template, row),
      after: to < 0 ? null : to,
      stations,
      inWork: holds ? makes : 0,
      readings: machine.readings.map(
        ({ id, normal, atRest, warnLow = -Infinity, warnHigh = Infinity, settleMinutes }) => ({
          id,
          normal,
          warnLow,
          warnHigh,
          // Only a reading that rests outside its limits needs time after a start.
          // After five times the settling time, less than 1% of the way is left.
          warmUpMinutes: atRest <= warnLow || atRest >= warnHigh ? settleMinutes * 5 : 0,
        }),
      ),
      defects: machine.defects.map(({ id }) => id),
      serviceEvery: machine.service.everyHours * 3600,
      reasons: machine.faults.map(({ id }) => id),
      unitsPerPiece: at(unitsPerPiece, row),
    })),
    alarms: { ...template.alarms, stationMinutes: template.alarms.stationMinutes ?? 10 },
    products: template.products,
    reasons: template.reasons.map(({ id }) => id),
    sources: line.sources,
    bottleneck,
    fullSpeed: slowest.cyclesPerSecond * slowest.makes,
    ratedSpeed:
      slowest.cyclesPerSecond *
      slowest.makes *
      (1 - slowest.template.rejectShare) *
      at(unitsPerPiece, bottleneck),
    startLevels: line.buffers.map(({ normal }) => normal),
    setupSeconds: Math.max(...line.machines.map(({ setupSeconds }) => setupSeconds)),
    orderSizes: template.orderSizes,
    shiftTarget: template.shiftTarget,

    isPlanned: (time) => isPlanned(line, time),
    shiftAt: (time) => shiftAt(line, time),
    shiftEndAfter: (time) => {
      const now = shiftAt(line, time)
      return now.end > time ? now.end : shiftAt(line, workDoneAt(line, time, 1)).end
    },
    finishAfter: (from, seconds) => workDoneAt(line, from, seconds),
  }
}
