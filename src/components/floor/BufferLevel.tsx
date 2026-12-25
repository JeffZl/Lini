import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { useFormat } from '@/lib/useFormat'
import type { FloorBuffer } from './FloorMap'
import type { Box, FloorLayout } from './layout'

interface BufferLevelProps {
  buffer: FloorBuffer
  gap: Box
  direction: FloorLayout['direction']
  /** Material is arriving from the machine before it. */
  filling: boolean
  /** Material is leaving to the machine after it. */
  emptying: boolean
  faded: boolean
}

/** Of the 12 px monospace font. */
const characterWidth = 7.2
const tank = { width: 24, height: 48 }

/** The pipe between two machines, with a tank that fills from the bottom. */
export function BufferLevel({
  buffer,
  gap,
  direction,
  filling,
  emptying,
  faded,
}: BufferLevelProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const clipId = useId()

  const upright = direction === 'vertical'
  const cx = upright ? gap.x + 28 : gap.x + gap.width / 2
  const cy = gap.y + gap.height / 2
  const top = cy - tank.height / 2
  const share = buffer.capacity > 0 ? Math.min(1, Math.max(0, buffer.level / buffer.capacity)) : 0

  const pipes = upright
    ? [
        { d: `M${cx} ${gap.y}V${top}`, moving: filling },
        { d: `M${cx} ${top + tank.height}V${gap.y + gap.height}`, moving: emptying },
      ]
    : [
        { d: `M${gap.x} ${cy}H${cx - tank.width / 2}`, moving: filling },
        { d: `M${cx + tank.width / 2} ${cy}H${gap.x + gap.width}`, moving: emptying },
      ]

  const level = format.number(buffer.level)
  const full = t('format.level', { level, capacity: format.number(buffer.capacity) })
  // Big numbers do not fit between two machines on a tablet. The tank shows the rest.
  const amount = !upright && full.length * characterWidth > gap.width - 4 ? level : full

  return (
    <g
      role="img"
      aria-label={t('floorMap.buffer', {
        name: buffer.name,
        level: format.number(buffer.level),
        capacity: format.number(buffer.capacity),
        unit: buffer.unit,
      })}
    >
      {pipes.map(({ d, moving }) => (
        <g key={d} fill="none" strokeWidth={4}>
          <path d={d} className="stroke-running" />
          {moving && (
            <path d={d} className="stroke-foreground material-flow" strokeDasharray="4 12" />
          )}
        </g>
      ))}

      <clipPath id={clipId}>
        <rect x={cx - tank.width / 2} y={top} width={tank.width} height={tank.height} rx={2} />
      </clipPath>
      <rect
        x={cx - tank.width / 2}
        y={top}
        width={tank.width}
        height={tank.height}
        rx={2}
        className="fill-background"
      />
      <g clipPath={`url(#${clipId})`} className={cn(faded && 'opacity-50')}>
        <rect
          x={cx - tank.width / 2}
          y={top}
          width={tank.width}
          height={tank.height}
          className="fill-muted-foreground transition-transform duration-300 motion-reduce:transition-none"
          style={{ transform: `translateY(${(1 - share) * tank.height}px)` }}
        />
      </g>
      <rect
        x={cx - tank.width / 2}
        y={top}
        width={tank.width}
        height={tank.height}
        rx={2}
        className="stroke-muted-foreground fill-none"
        strokeWidth={1.5}
      />

      {upright ? (
        <text x={cx + tank.width / 2 + 12} y={cy} dominantBaseline="central" className="text-xs">
          <tspan className={cn('fill-foreground font-mono', faded && 'opacity-75')}>{amount}</tspan>
          <tspan className="fill-muted-foreground" dx={6}>
            {buffer.name}
          </tspan>
        </text>
      ) : (
        <text x={cx} textAnchor="middle" className="text-xs">
          <tspan
            y={top + tank.height + 16}
            className={cn('fill-foreground font-mono', faded && 'opacity-75')}
          >
            {amount}
          </tspan>
          <tspan x={cx} dy={14} className="fill-muted-foreground">
            {buffer.unit}
          </tspan>
        </text>
      )}
    </g>
  )
}
