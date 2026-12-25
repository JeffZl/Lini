import { expect, it } from 'vitest'
import { prepareLine } from './line'
import { nextPlannedTime, shiftAt, workDoneAt } from './shifts'
import { testTemplate } from './testLine'

const hour = 3600
const day = 24 * hour
const line = prepareLine(
  testTemplate({
    shifts: [
      { name: 'late', start: 14 * 60, minutes: 480, breaks: [{ after: 240, minutes: 30 }] },
      { name: 'early', start: 6 * 60, minutes: 480, breaks: [] },
    ],
  }),
)

it('finds the shift at any time of day', () => {
  expect(shiftAt(line, day + 7 * hour)).toEqual({
    name: 'early',
    start: day + 6 * hour,
    end: day + 14 * hour,
  })
  expect(shiftAt(line, day + 14 * hour).name).toBe('late')
  expect(shiftAt(line, day + 23 * hour)).toMatchObject({ name: 'late', start: day + 14 * hour })
  expect(shiftAt(line, day + 2 * hour)).toMatchObject({ name: 'late', start: -10 * hour + day })
})

it('finds when the line runs again', () => {
  expect(nextPlannedTime(line, 7 * hour)).toBe(7 * hour)
  expect(nextPlannedTime(line, 18 * hour + 5)).toBe(18.5 * hour)
  expect(nextPlannedTime(line, 22 * hour)).toBe(day + 6 * hour)
})

it('finds when work is done, leaving out breaks and nights', () => {
  expect(workDoneAt(line, 7 * hour, 2 * hour)).toBe(9 * hour)
  expect(workDoneAt(line, 17 * hour, 2 * hour)).toBe(19.5 * hour)
  expect(workDoneAt(line, 21 * hour, 2 * hour)).toBe(day + 7 * hour)
  expect(workDoneAt(line, 23 * hour, 0)).toBe(day + 6 * hour)
})
