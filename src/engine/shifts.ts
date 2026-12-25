import { isPlanned, type Line } from './line'

const day = 24 * 3600

export interface ShiftTimes {
  /** A message key. */
  name: string
  start: number
  end: number
}

/** The shift going on at a moment, or the last one before it. */
export function shiftAt(line: Line, time: number): ShiftTimes {
  let latest: ShiftTimes | undefined
  const midnight = Math.floor(time / day) * day
  for (const { name, start, minutes } of line.template.shifts) {
    let begins = midnight + start * 60
    if (begins > time) begins -= day
    if (!latest || begins > latest.start) {
      latest = { name, start: begins, end: begins + minutes * 60 }
    }
  }
  if (!latest) throw new Error('A line has at least one shift.')
  return latest
}

/** The next moment the line is planned to run, which may be right now. */
export function nextPlannedTime(line: Line, time: number): number {
  if (isPlanned(line, time)) return time
  let next = (Math.floor(time / 60) + 1) * 60
  for (let minute = 0; minute < 24 * 60 && !isPlanned(line, next); minute++) next += 60
  return next
}

/** When so many seconds of planned time have passed. */
export function workDoneAt(line: Line, from: number, seconds: number): number {
  let time = nextPlannedTime(line, from)
  let left = seconds
  while (left > 0) {
    const untilMinute = 60 - (time % 60)
    if (left <= untilMinute) return Math.round(time + left)
    left -= untilMinute
    time = nextPlannedTime(line, time + untilMinute)
  }
  return time
}
