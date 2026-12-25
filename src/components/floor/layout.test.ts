import { describe, expect, it } from 'vitest'
import { layoutLine } from './layout'

describe('layoutLine', () => {
  it.each([648, 720, 1176])('spans the panel without overlap at %i px', (width) => {
    const { nodes, gaps, width: total } = layoutLine(4, width, 'horizontal')
    expect(total).toBe(width)
    nodes.slice(1).forEach((node, i) => {
      const before = nodes[i]
      const gap = gaps[i]
      if (!before || !gap) throw new Error('missing box')
      expect(gap.x).toBeCloseTo(before.x + before.width)
      expect(node.x).toBeCloseTo(gap.x + gap.width)
    })
    const last = nodes.at(-1)
    expect((last?.x ?? 0) + (last?.width ?? 0)).toBeLessThanOrEqual(width)
  })

  it('grows wider than the panel rather than squeezing twelve machines', () => {
    const layout = layoutLine(12, 648, 'horizontal')
    expect(layout.width).toBeGreaterThan(648)
    expect(layout.nodes[0]?.width).toBeGreaterThanOrEqual(104)
  })

  it('stacks machines on a phone', () => {
    const { nodes, width } = layoutLine(4, 328, 'vertical')
    expect(width).toBe(328)
    expect(nodes.map((node) => node.y)).toEqual([5, 165, 325, 485])
  })

  it('copes with no machines', () => {
    expect(layoutLine(0, 328, 'vertical').nodes).toEqual([])
  })
})
