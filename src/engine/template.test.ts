import { describe, expect, it } from 'vitest'
import { isPlanned, prepareLine } from './line'
import { templateSchema, type Template } from './template'
import { overheating, testMachine, testTemplate } from './testLine'

const problems = (changes: Partial<Template>) => {
  const result = templateSchema.safeParse(testTemplate(changes))
  return result.success ? [] : result.error.issues.map(({ message }) => message)
}

describe('template checks', () => {
  it('accepts a good line', () => {
    expect(problems({})).toEqual([])
  })

  it.each<[string, Partial<Template>, RegExp]>([
    ['an unknown bottleneck', { bottleneck: 'ghost' }, /bottleneck/],
    ['a missing buffer', { buffers: [] }, /one buffer between/],
    [
      'machines that do not fit together',
      { machines: [testMachine('first', 'raw', 'cut'), testMachine('second', 'raw', 'done')] },
      /material that comes before/,
    ],
    [
      'two machines with one id',
      { machines: [testMachine('same', 'raw', 'cut'), testMachine('same', 'cut', 'done')] },
      /used twice/,
    ],
    [
      'a normal level above capacity',
      { buffers: [{ material: 'cut', capacity: 5, normal: 8, restart: 2 }] },
      /below capacity/,
    ],
    [
      'overlapping shifts',
      {
        shifts: [
          { name: 'night', start: 1380, minutes: 480, breaks: [] },
          { name: 'early', start: 360, minutes: 480, breaks: [] },
        ],
      },
      /overlap/,
    ],
    [
      'a drift without a limit',
      {
        machines: [
          testMachine('first', 'raw', 'cut', { ...overheating, readings: [] }),
          testMachine('second', 'cut', 'done'),
        ],
      },
      /safety limit/,
    ],
    [
      'an endless speed',
      {
        machines: [
          testMachine('first', 'raw', 'cut', {
            speed: { amount: Infinity, unit: 'x', pieces: 1, per: 'minute' },
          }),
          testMachine('second', 'cut', 'done'),
        ],
      },
      /./,
    ],
  ])('refuses %s', (_name, changes, message) => {
    expect(problems(changes).join(' ')).toMatch(message)
  })
})

it('plans shifts past midnight and leaves out breaks', () => {
  const line = prepareLine(
    testTemplate({
      shifts: [{ name: 'night', start: 1380, minutes: 480, breaks: [{ after: 120, minutes: 30 }] }],
    }),
  )
  const at = (hour: number, minute: number) => isPlanned(line, (hour * 60 + minute) * 60)
  expect([at(22, 59), at(23, 0), at(0, 59), at(1, 0), at(1, 30), at(6, 59), at(7, 0)]).toEqual([
    false,
    true,
    true,
    false,
    true,
    true,
    false,
  ])
})
