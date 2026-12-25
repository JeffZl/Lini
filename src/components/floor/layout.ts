/** Places a straight line of machines. Joining branches arrive with furniture (Phase 7). */

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface FloorLayout {
  direction: 'horizontal' | 'vertical'
  width: number
  height: number
  nodes: Box[]
  /** The gap between each machine and the next. */
  gaps: Box[]
}

/** Room for the selection outline, which is drawn outside a machine. */
const edge = 5
const horizontal = { nodeHeight: 136, minNode: 104, maxNode: 208, minGap: 60, maxGap: 104 }
const vertical = { nodeHeight: 88, gap: 72 }

export function layoutLine(
  count: number,
  available: number,
  direction: FloorLayout['direction'],
): FloorLayout {
  const nodes: Box[] = []
  const gaps: Box[] = []

  if (direction === 'vertical') {
    const { nodeHeight, gap } = vertical
    const width = available - edge * 2
    for (let i = 0; i < count; i++) {
      const y = edge + i * (nodeHeight + gap)
      nodes.push({ x: edge, y, width, height: nodeHeight })
      if (i < count - 1) gaps.push({ x: edge, y: y + nodeHeight, width, height: gap })
    }
    const height = count ? edge * 2 + count * nodeHeight + (count - 1) * gap : 0
    return { direction, width: available, height, nodes, gaps }
  }

  const { nodeHeight, minNode, maxNode, minGap, maxGap } = horizontal
  const inner = available - edge * 2
  const between = Math.max(count - 1, 1)
  const wishedGap = Math.min(maxGap, Math.max(minGap, inner * 0.1))
  const node = Math.min(maxNode, Math.max(minNode, (inner - wishedGap * (count - 1)) / count))
  // Left-over space goes to the gaps, so the line always spans the panel.
  const gap = Math.max(wishedGap, (inner - node * count) / between)
  for (let i = 0; i < count; i++) {
    const x = edge + i * (node + gap)
    nodes.push({ x, y: edge, width: node, height: nodeHeight })
    if (i < count - 1) gaps.push({ x: x + node, y: edge, width: gap, height: nodeHeight })
  }
  const width = Math.max(available, edge * 2 + node * count + gap * (count - 1))
  return { direction, width, height: nodeHeight + edge * 2, nodes, gaps }
}
