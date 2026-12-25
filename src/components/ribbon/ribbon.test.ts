import { describe, expect, it } from 'vitest'
import {
  timeTicks,
  nearestStop,
  stopsInChain,
  upTo,
  type RibbonSegment,
  recentWindow,
} from './ribbon'

const segments: RibbonSegment[] = [
  { id: 'a', state: 'running', start: 0, end: 100 },
  { id: 'b', state: 'down', start: 100, end: 110, chainId: 'one' },
  { id: 'c', state: 'running', start: 110, end: 200 },
  { id: 'd', state: 'starved', start: 200, end: 260, chainId: 'two' },
]

describe('nearestStop', () => {
  it('finds a stop under or near the tap', () => {
    expect(nearestStop(segments, 105, 20)?.id).toBe('b')
    expect(nearestStop(segments, 90, 20)?.id).toBe('b')
    expect(nearestStop(segments, 190, 20)?.id).toBe('d')
  })

  it('ignores taps far from any stop', () => {
    expect(nearestStop(segments, 40, 20)).toBeUndefined()
  })
})

describe('stopsInChain', () => {
  it('returns the chain in line order', () => {
    const stops = stopsInChain(
      [
        { id: 'm1', name: 'One', segments },
        {
          id: 'm2',
          name: 'Two',
          segments: [{ id: 'x', state: 'starved', start: 120, end: 130, chainId: 'one' }],
        },
      ],
      'one',
    )
    expect(stops.map(({ row, segment }) => [row, segment.id])).toEqual([
      [0, 'b'],
      [1, 'x'],
    ])
  })
})

describe('timeTicks', () => {
  it('labels every hour when there is room, fewer when there is not', () => {
    expect(timeTicks(7 * 3600, 15 * 3600, 900)).toHaveLength(9)
    expect(timeTicks(7 * 3600, 15 * 3600, 300).map((time) => time / 3600)).toEqual([8, 10, 12, 14])
  })

  it('returns nothing without a width or a period', () => {
    expect(timeTicks(0, 3600, 0)).toEqual([])
    expect(timeTicks(10, 10, 100)).toEqual([])
  })
})

describe('upTo', () => {
  it('hides the future and cuts the current segment short', () => {
    const [machine] = upTo([{ id: 'm', name: 'M', segments }], 105)
    expect(machine?.segments.map(({ id, end }) => [id, end])).toEqual([
      ['a', 100],
      ['b', 105],
    ])
  })
})

describe('recentWindow', () => {
  const shift = { start: 7 * 3600, end: 15 * 3600 }
  const at = (hours: number) => {
    const { start, end } = recentWindow(shift, hours * 3600)
    return [start / 3600, end / 3600]
  }

  it('begins with the shift and then follows in half-hour steps', () => {
    expect(at(7)).toEqual([7, 9])
    expect(at(8.9)).toEqual([7, 9])
    expect(at(9)).toEqual([7.5, 9.5])
    expect(at(9.4)).toEqual([7.5, 9.5])
  })

  it('stays inside the shift, also after it has ended', () => {
    expect(at(14.9)).toEqual([13, 15])
    expect(at(20)).toEqual([13, 15])
  })
})
