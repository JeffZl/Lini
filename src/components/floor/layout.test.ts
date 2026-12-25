import { describe, expect, it } from 'vitest'
import { layoutLine } from './layout'

const straight = (count: number) =>
  Array.from({ length: count }, (_, row) => (row < count - 1 ? row + 1 : null))
/** Three machines and two machines that meet, as for a table and its legs. */
const joining = [1, 2, 5, 4, 5, 6, null]

describe('layoutLine', () => {
  it.each([648, 720, 1176])('spans the panel without overlap at %i px', (width) => {
    const { nodes, links, width: total } = layoutLine(straight(4), width, 'horizontal')
    expect(total).toBe(width)
    nodes.slice(1).forEach((node, i) => {
      const before = nodes[i]
      const box = links[i]?.box
      if (!before || !box) throw new Error('missing box')
      expect(box.x).toBeCloseTo(before.x + before.width)
      expect(node.x).toBeCloseTo(box.x + box.width)
    })
    const last = nodes.at(-1)
    expect((last?.x ?? 0) + (last?.width ?? 0)).toBeLessThanOrEqual(width)
  })

  it('grows wider than the panel rather than squeezing twelve machines', () => {
    const layout = layoutLine(straight(12), 648, 'horizontal')
    expect(layout.width).toBeGreaterThan(648)
    expect(layout.nodes[0]?.width).toBeGreaterThanOrEqual(104)
  })

  it('stacks machines on a phone', () => {
    const { nodes, width } = layoutLine(straight(4), 328, 'vertical')
    expect(width).toBe(328)
    expect(nodes.map((node) => node.y)).toEqual([5, 165, 325, 485])
  })

  it('gives each branch a lane and puts the join between them', () => {
    const { nodes, links } = layoutLine(joining, 1176, 'horizontal')
    const [top, , painted, legs, drilled, joined, last] = nodes
    expect(top?.y).toBe(painted?.y)
    expect(legs?.y).toBe(drilled?.y)
    expect(painted?.x).toBe(drilled?.x)
    expect(joined?.y).toBe(((top?.y ?? 0) + (legs?.y ?? 0)) / 2)
    expect(last?.y).toBe(joined?.y)
    expect(links.map(({ bends }) => bends)).toEqual([false, false, true, false, true, false])
  })

  it('leads a pipe past the other branch on a phone', () => {
    const { nodes, links } = layoutLine(joining, 328, 'vertical')
    expect(links.map(({ bends }) => bends)).toEqual([false, false, true, false, false, false])
    const [top, , , legs] = nodes
    expect(legs?.x).toBeGreaterThan(top?.x ?? 0)
    expect((legs?.x ?? 0) + (legs?.width ?? 0)).toBe((top?.x ?? 0) + (top?.width ?? 0))
  })

  it('copes with no machines', () => {
    expect(layoutLine([], 328, 'vertical').nodes).toEqual([])
    expect(layoutLine([], 1000, 'horizontal').nodes).toEqual([])
  })
})
