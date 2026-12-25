import { describe, expect, it } from 'vitest'
import {
  bufferLevelAt,
  buffers,
  machineIds,
  moments,
  sampleChains,
  sampleNow,
  segmentsOf,
  shiftStart,
  stateAt,
} from './sampleShift'

const everyMinute = Array.from(
  { length: (sampleNow - shiftStart) / 60 },
  (_, minute) => shiftStart + minute * 60,
)

describe('sample shift', () => {
  it.each(machineIds)('%s is always in exactly one state', (id) => {
    const segments = segmentsOf[id]
    expect(segments[0]?.start).toBe(shiftStart)
    expect(segments.at(-1)?.end).toBe(sampleNow)
    segments.slice(1).forEach((segment, i) => expect(segment.start).toBe(segments[i]?.end))
  })

  it('has empty buffers before starved machines and full ones after blocked machines', () => {
    for (const time of everyMinute) {
      machineIds.forEach((id, index) => {
        const before = buffers[index - 1]
        const after = buffers[index]
        const state = stateAt(id, time)
        if (state === 'starved' && before) expect(bufferLevelAt(before.id, time)).toBe(0)
        if (state === 'blocked' && after) expect(bufferLevelAt(after.id, time)).toBe(after.capacity)
      })
    }
  })

  it('names a cause for every chain', () => {
    const all = machineIds.flatMap((id) => segmentsOf[id])
    for (const chain of sampleChains) {
      expect(all.find(({ id }) => id === chain.causeId)).toMatchObject({
        state: 'down',
        chainId: chain.id,
      })
    }
  })

  it('jumps to moments that show the whole chain', () => {
    const states = (time: number) => machineIds.map((id) => stateAt(id, time))
    expect(states(moments.normal)).toEqual(['running', 'running', 'running', 'running'])
    expect(states(moments.extruder)).toEqual(['down', 'starved', 'starved', 'starved'])
    expect(states(moments.cutter)).toEqual(['blocked', 'blocked', 'down', 'starved'])
  })
})
