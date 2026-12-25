import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { measureWith, useFontLoads, wrapText } from '@/lib/wrapText'
import type { MachineState } from '@/model/state'
import type { FloorMachine } from './FloorMap'
import type { Box, FloorLayout } from './layout'
import { stateLook } from './stateLook'

interface MachineNodeProps {
  machine: FloorMachine
  box: Box
  direction: FloorLayout['direction']
  patternId: string
  selected: boolean
  faded: boolean
  onSelect?: ((id: string) => void) | undefined
}

const nameFont = '600 14px Barlow, "Noto Sans SC Variable", system-ui, sans-serif'
const labelFont = '12px Barlow, "Noto Sans SC Variable", system-ui, sans-serif'
/** One character of the monospace font, at 12 and 14 px. */
const monoWidth = 7.2
const largeMonoWidth = 8.4
const padding = 10
const bandSize = 6

/**
 * A patterned edge on the side that causes the wait: towards the empty buffer
 * when starved, towards the full one when blocked.
 */
function waitingBand(state: MachineState, box: Box, upright: boolean): Box | undefined {
  if (state !== 'starved' && state !== 'blocked') return undefined
  const inner = { x: box.x + 1, y: box.y + 1, width: box.width - 2, height: box.height - 2 }
  const atEnd = state === 'blocked'
  return upright
    ? { ...inner, y: atEnd ? inner.y + inner.height - bandSize : inner.y, height: bandSize }
    : { ...inner, x: atEnd ? inner.x + inner.width - bandSize : inner.x, width: bandSize }
}

export function MachineNode({
  machine,
  box,
  direction,
  patternId,
  selected,
  faded,
  onSelect,
}: MachineNodeProps) {
  const { t } = useTranslation()
  useFontLoads()

  const look = stateLook[machine.state]
  const stateName = t(`state.name.${machine.state}`)
  const name = [machine.name, machine.stations].filter(Boolean).join(' ')
  const { reading } = machine
  const upright = direction === 'vertical'
  const band = waitingBand(machine.state, box, upright)
  const left = box.x + padding + (!upright && machine.state === 'starved' ? bandSize : 0)
  const right = box.x + box.width - padding

  const nameLines = wrapText(
    name,
    upright ? box.width / 2 - padding : box.width - padding * 1.5 - (band ? bandSize : 0),
    2,
    measureWith(nameFont),
  )

  // Where a machine is too narrow for both, the value matters more than its name.
  const readingWidth = box.width - padding * 2 - (band ? bandSize : 0)
  const readingFits =
    reading &&
    measureWith(labelFont)(`${reading.label} `) + reading.value.length * monoWidth + 5 <=
      readingWidth

  // On a long line the unit moves below its number.
  const space = machine.rate.indexOf(' ')
  const splitRate = !upright && space > 0 && machine.rate.length * largeMonoWidth > readingWidth
  const rateParts = splitRate
    ? [machine.rate.slice(0, space), machine.rate.slice(space + 1)]
    : [machine.rate]

  // In the order it is drawn, so that what people see and hear match.
  const label = t('floorMap.machine', {
    name,
    state: stateName,
    values: [
      machine.rate,
      reading &&
        (readingFits ? `${reading.label} ${reading.value}` : `${reading.value} ${reading.label}`),
    ]
      .filter(Boolean)
      .join(', '),
  })

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect?.(machine.id)
  }
  const interactive = onSelect
    ? {
        role: 'button',
        tabIndex: 0,
        'aria-pressed': selected,
        onClick: () => onSelect(machine.id),
        onKeyDown,
      }
    : { role: 'img' }

  const Icon = look.icon
  return (
    <g
      {...interactive}
      aria-label={label}
      className={cn('group outline-none', onSelect && 'cursor-pointer')}
      data-state={machine.state}
    >
      <rect
        x={box.x - 3.5}
        y={box.y - 3.5}
        width={box.width + 7}
        height={box.height + 7}
        rx={7}
        strokeWidth={2}
        className={cn(
          'fill-none group-focus-visible:stroke-foreground',
          selected ? 'stroke-foreground' : 'stroke-transparent',
        )}
      />
      <rect
        {...box}
        rx={4}
        strokeWidth={1.5}
        strokeDasharray={machine.state === 'idle' ? '5 4' : undefined}
        className={look.body}
      />
      {band && <rect {...band} fill={`url(#${patternId}-${machine.state})`} />}

      <text className={cn('text-sm font-semibold', look.ink)}>
        {nameLines.map((line, index) => (
          <tspan key={line} x={left} y={box.y + 50 + index * 18}>
            {/* Trailing spaces keep neighbouring texts apart for screen readers. */}
            {`${line} `}
          </tspan>
        ))}
      </text>
      <Icon
        x={left}
        y={box.y + 14}
        width={16}
        height={16}
        className={look.ink}
        style={{ fill: 'none' }}
        aria-hidden
      />
      <text x={left + 22} y={box.y + 26.5} className={cn('text-xs font-medium', look.ink)}>
        {`${stateName} `}
      </text>

      <g textAnchor={upright ? 'end' : 'start'}>
        <text
          x={upright ? right : left}
          y={upright ? box.y + 50 : box.y + box.height - (splitRate ? 46 : 30)}
          className={cn('font-mono text-sm', look.ink, faded && 'opacity-75')}
        >
          {rateParts.map((part, index) => (
            <tspan
              key={index}
              {...(index > 0 && { x: left, dy: 15, className: 'font-sans text-xs' })}
            >
              {`${part} `}
            </tspan>
          ))}
        </text>
        {reading && (
          <text
            x={upright ? right : left}
            y={upright ? box.y + 71 : box.y + box.height - 12}
            className={cn('text-xs', look.quietInk)}
          >
            {readingFits && `${reading.label} `}
            <tspan dx={readingFits ? 5 : 0} className="font-mono">
              {reading.value}
            </tspan>
          </text>
        )}
      </g>
    </g>
  )
}
