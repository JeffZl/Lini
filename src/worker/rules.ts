import { at, isPlanned, type Line } from '@/engine/line'
import { shiftAt, workDoneAt } from '@/engine/shifts'
import type { Rules } from '@/monitoring/rules'

/** Tells monitoring what an engineer would enter about this factory, and nothing more. */
export function rulesFor(line: Line): Rules {
  const { template } = line
  const finished = at(template.materials, template.materials.length - 1).pieces

  /** Finished units one good piece from each machine becomes, with normal rejects on the way. */
  const unitsPerPiece = line.machines.map((_, row) =>
    line.machines
      .slice(row + 1)
      .reduce(
        (worth, { takes, makes, template: { rejectShare } }) =>
          (worth * makes * (1 - rejectShare)) / takes,
        1 / finished,
      ),
  )
  const bottleneck = template.machines.findIndex(({ id }) => id === template.bottleneck)
  const slowest = at(line.machines, bottleneck)

  return {
    machines: line.machines.map(({ template: machine }, row) => ({
      id: machine.id,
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
    alarms: template.alarms,
    products: template.products,
    reasons: template.reasons.map(({ id }) => id),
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
