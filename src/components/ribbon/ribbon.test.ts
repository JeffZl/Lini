import { describe, expect, it } from 'vitest'
import { hourTicks, nearestStop, stopsInChain, upTo, type RibbonSegment } from './ribbon'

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

describe('hourTicks', () => {
  it('labels every hour when there is room, fewer when there is not', () => {
    expect(hourTicks(7 * 3600, 15 * 3600, 900)).toHaveLength(9)
    expect(hourTicks(7 * 3600, 15 * 3600, 300).map((time) => time / 3600)).toEqual([
      7, 9, 11, 13, 15,
    ])
  })

  it('returns nothing without a width or a period', () => {
    expect(hourTicks(0, 3600, 0)).toEqual([])
    expect(hourTicks(10, 10, 100)).toEqual([])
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
