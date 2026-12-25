import { stateLook } from '@/components/floor/stateLook'
import { cn } from '@/lib/utils'
import type { RibbonSegment } from './ribbon'

export const barHeight = 18

export function Segment(props: {
  segment: RibbonSegment
  x: number
  y: number
  width: number
  patternId: string
  dimmed?: boolean
  emphasized?: boolean
}) {
  const { state } = props.segment
  const stopped = state !== 'running' && state !== 'idle'
  // A short stop still has to be visible across an eight-hour shift.
  const width = Math.max(props.width, stopped ? 3 : 0)
  const box = { x: props.x, y: props.y, width, height: barHeight }
  const inset = {
    x: box.x + 0.5,
    y: box.y + 0.5,
    width: Math.max(width - 1, 0),
    height: barHeight - 1,
  }
  return (
    <g className={cn(props.dimmed && 'opacity-35')} data-state={state}>
      {state !== 'idle' && <rect {...box} className={stateLook[state].segment} />}
      {(state === 'starved' || state === 'blocked') && (
        <rect {...box} fill={`url(#${props.patternId}-${state})`} />
      )}
      {state === 'idle' && (
        <rect {...inset} strokeDasharray="3 3" className="stroke-muted-foreground fill-none" />
      )}
      {stopped && (
        <rect
          {...inset}
          strokeWidth={props.emphasized ? 2 : 1}
          className="stroke-foreground fill-none"
        />
      )}
    </g>
  )
}
