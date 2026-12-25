/** Places the machines of a line, with branches that join. */

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** The way from one machine to the machine it supplies, with a buffer on it. */
export interface Link {
  /** Room for the buffer and its texts. */
  box: Box
  /** SVG paths, up to the buffer and on from it. */
  before: string
  after: string
  /** The second path turns a corner, so there is less room beside the buffer. */
  bends: boolean
}

export interface FloorLayout {
  direction: 'horizontal' | 'vertical'
  width: number
  height: number
  nodes: Box[]
  /** One for each machine that supplies another, in the same order as the machines. */
  links: Link[]
}

/** Room for the selection outline, which is drawn outside a machine. */
const edge = 5
const horizontal = {
  nodeHeight: 136,
  minNode: 104,
  maxNode: 208,
  minGap: 60,
  maxGap: 104,
  laneGap: 24,
  /** How far from its corner a pipe may enter a machine. */
  corner: 14,
}
const vertical = { nodeHeight: 88, gap: 72, detour: 20 }

export const tank = { width: 24, height: 48 }
/** Where the buffer stands in a vertical line, from the left. */
const tankInset = 28

/** `supplies` holds the place of the machine that each one supplies, or null at the end. */
export function layoutLine(
  supplies: readonly (number | null)[],
  available: number,
  direction: FloorLayout['direction'],
): FloorLayout {
  return direction === 'vertical' ? stack(supplies, available) : spread(supplies, available)
}

/** Top to bottom. A pipe that skips machines of another branch runs past them on the left. */
function stack(supplies: readonly (number | null)[], available: number): FloorLayout {
  const { nodeHeight, gap, detour } = vertical
  const count = supplies.length
  const skipping = supplies.flatMap((to, from) => (to !== null && to > from + 1 ? [from] : []))
  const passing = (row: number) =>
    skipping.filter((from) => row > from && row < (supplies[from] ?? 0)).length
  const deepest = Math.max(0, ...supplies.map((_, row) => passing(row)))

  const nodes = supplies.map((_, row) => {
    const x = edge + passing(row) * detour
    const y = edge + row * (nodeHeight + gap)
    return { x, y, width: available - edge - x, height: nodeHeight }
  })
  const links = supplies.flatMap((to, from): Link[] => {
    const start = nodes[from]
    const end = to === null ? undefined : nodes[to]
    if (to === null || !start || !end) return []
    const box = { x: start.x, y: start.y + nodeHeight, width: start.width, height: gap }
    const x = box.x + tankInset
    const top = box.y + (gap - tank.height) / 2
    const bottom = top + tank.height
    const side = edge + (deepest - passing(from) - 1) * detour + 8
    const bends = to > from + 1
    return [
      {
        box,
        before: `M${x} ${box.y}V${top}`,
        after: bends
          ? `M${x} ${bottom}V${bottom + 5}H${side}V${end.y - 6}H${end.x + tankInset}V${end.y}`
          : `M${x} ${bottom}V${end.y}`,
        bends,
      },
    ]
  })
  const height = count ? edge * 2 + count * nodeHeight + (count - 1) * gap : 0
  return { direction: 'vertical', width: available, height, nodes, links }
}

/** Left to right, with one lane for each branch. Branches end up side by side where they join. */
function spread(supplies: readonly (number | null)[], available: number): FloorLayout {
  const { nodeHeight, minNode, maxNode, minGap, maxGap, laneGap, corner } = horizontal
  const steps: number[] = []
  for (let row = supplies.length - 1; row >= 0; row--) {
    const to = supplies[row]
    steps[row] = typeof to === 'number' ? (steps[to] ?? 0) + 1 : 0
  }
  const columns = supplies.length ? Math.max(...steps) + 1 : 0

  const lanes: number[] = []
  supplies.forEach((_, row) => {
    const before = supplies.flatMap((to, from) => (to === row ? [lanes[from] ?? 0] : []))
    lanes[row] = before.length
      ? (Math.min(...before) + Math.max(...before)) / 2
      : supplies.slice(0, row).filter((_, other) => !supplies.includes(other)).length
  })

  const inner = available - edge * 2
  const wishedGap = Math.min(maxGap, Math.max(minGap, inner * 0.1))
  const node = Math.min(maxNode, Math.max(minNode, (inner - wishedGap * (columns - 1)) / columns))
  // Left-over space goes to the gaps, so the line always spans the panel.
  const gap = Math.max(wishedGap, (inner - node * columns) / Math.max(columns - 1, 1))

  const nodes = supplies.map((_, row) => ({
    x: edge + (columns - 1 - (steps[row] ?? 0)) * (node + gap),
    y: edge + (lanes[row] ?? 0) * (nodeHeight + laneGap),
    width: node,
    height: nodeHeight,
  }))
  const links = supplies.flatMap((to, from): Link[] => {
    const start = nodes[from]
    const end = to === null ? undefined : nodes[to]
    if (!start || !end) return []
    const box = { x: start.x + node, y: start.y, width: gap, height: nodeHeight }
    const y = box.y + nodeHeight / 2
    const middle = box.x + gap / 2
    const goal = Math.min(Math.max(y, end.y + corner), end.y + nodeHeight - corner)
    const bends = goal !== y
    const right = middle + tank.width / 2
    return [
      {
        box,
        before: `M${box.x} ${y}H${middle - tank.width / 2}`,
        after: bends
          ? `M${right} ${y}H${box.x + gap - 9}V${goal}H${end.x}`
          : `M${right} ${y}H${end.x}`,
        bends,
      },
    ]
  })
  const laneCount = Math.max(0, ...lanes) + 1
  return {
    direction: 'horizontal',
    width: Math.max(available, edge * 2 + node * columns + gap * (columns - 1)),
    height: laneCount * nodeHeight + (laneCount - 1) * laneGap + edge * 2,
    nodes,
    links,
  }
}
