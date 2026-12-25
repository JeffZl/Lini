import { useId, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { stateLook } from '@/components/floor/stateLook'
import { StatePatterns } from '@/components/floor/StatePatterns'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useElementWidth } from '@/lib/useElementWidth'
import { useFormat } from '@/lib/useFormat'
import { measureWith, useFontLoads, wrapText } from '@/lib/wrapText'
import { ChainList } from './ChainList'
import {
  hourTicks,
  nearestStop,
  stopsInChain,
  upTo,
  type RibbonMachine,
  type RibbonSegment,
  type StopChain,
} from './ribbon'
import { RibbonTable } from './RibbonTable'

interface StateRibbonProps {
  /** In line order, so a spreading stop reads as a diagonal step. */
  machines: readonly RibbonMachine[]
  chains: readonly StopChain[]
  start: number
  end: number
  /** The simulated time to mark. Nothing is drawn after it. */
  now: number
  selectedChainId?: string | undefined
  onSelectChain: (chainId: string | undefined) => void
}

const rowHeight = 44
const barHeight = 18
const axisHeight = 24
/** How far from a stop a tap still counts, in pixels. */
const tapReach = 22
const nameFont = '500 14px Barlow, "Noto Sans SC Variable", system-ui, sans-serif'

export function StateRibbon(props: StateRibbonProps) {
  const { t } = useTranslation()
  const [asTable, setAsTable] = useState(false)
  const known = { ...props, machines: upTo(props.machines, props.now) }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {asTable ? <RibbonTable {...known} /> : <RibbonChart {...known} />}
        <Button variant="outline" className="self-start" onClick={() => setAsTable(!asTable)}>
          {asTable ? t('ribbon.showRibbon') : t('ribbon.showTable')}
        </Button>
      </div>
      <ChainList {...known} />
    </div>
  )
}

function RibbonChart({
  machines,
  chains,
  start,
  end,
  now,
  selectedChainId,
  onSelectChain,
}: StateRibbonProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const patternId = useId()
  const [ref, width] = useElementWidth()
  useFontLoads()

  // On narrow screens the name sits above its bar instead of beside it.
  const stacked = width < 560
  const nameWidth = stacked ? 0 : 136
  // The right margin holds half of the last hour label.
  const chartWidth = Math.max(0, width - nameWidth - 20)
  const height = machines.length * rowHeight + axisHeight

  const x = (time: number) => nameWidth + ((time - start) / (end - start)) * chartWidth
  const barTop = (row: number) => row * rowHeight + (stacked ? 21 : (rowHeight - barHeight) / 2)

  const chain = chains.find(({ id }) => id === selectedChainId)
  const chainStops = chain ? stopsInChain(machines, chain.id) : []
  const measureName = measureWith(nameFont)

  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const machine = machines[Math.floor((event.clientY - bounds.top) / rowHeight)]
    const secondsPerPixel = (end - start) / chartWidth
    const time = start + (event.clientX - bounds.left - nameWidth) * secondsPerPixel
    const stop = machine && nearestStop(machine.segments, time, tapReach * secondsPerPixel)
    onSelectChain(stop?.chainId === selectedChainId ? undefined : stop?.chainId)
  }

  return (
    <div ref={ref} style={{ minHeight: height }}>
      {width > 0 && (
        <svg
          role="img"
          aria-label={t('ribbon.label', { start: format.time(start), end: format.time(now) })}
          width={width}
          height={height}
          className="block cursor-pointer select-none"
          onClick={onClick}
        >
          <StatePatterns id={patternId} />

          {hourTicks(start, end, chartWidth).map((time) => {
            const atStart = stacked && time === start
            return (
              <g key={time}>
                <path
                  d={`M${x(time)} ${stacked ? 20 : 4}V${machines.length * rowHeight + 4}`}
                  className="stroke-border"
                />
                <text
                  x={x(time)}
                  y={height - 6}
                  textAnchor={atStart ? 'start' : 'middle'}
                  className="fill-muted-foreground font-mono text-xs"
                >
                  {format.time(time)}
                </text>
              </g>
            )
          })}

          {machines.map((machine, row) => (
            <g key={machine.id}>
              <text
                x={0}
                y={stacked ? row * rowHeight + 15 : row * rowHeight + rowHeight / 2}
                dominantBaseline={stacked ? undefined : 'central'}
                className="fill-foreground text-sm font-medium"
              >
                {wrapText(machine.name, stacked ? width : nameWidth - 12, 1, measureName)[0]}
              </text>
              {machine.segments.map((segment) => (
                <Segment
                  key={segment.id}
                  segment={segment}
                  x={x(segment.start)}
                  y={barTop(row)}
                  width={x(segment.end) - x(segment.start)}
                  patternId={patternId}
                  dimmed={chain !== undefined && segment.chainId !== chain.id}
                  emphasized={chain !== undefined && segment.chainId === chain.id}
                />
              ))}
            </g>
          ))}

          {chain && (
            <g className="pointer-events-none">
              <path
                d={chainStops
                  .map(({ row, segment }, index) => {
                    const at = x(segment.start)
                    return `${index ? 'L' : 'M'}${at} ${barTop(row)}V${barTop(row) + barHeight}`
                  })
                  .join('')}
                className="stroke-foreground fill-none"
                strokeWidth={2}
                strokeLinejoin="round"
              />
              {chainStops
                .filter(({ segment }) => segment.id === chain.causeId)
                .map(({ row, segment }) => (
                  <circle
                    key={segment.id}
                    cx={x(segment.start)}
                    cy={barTop(row) + barHeight / 2}
                    r={6}
                    strokeWidth={2.5}
                    className="fill-foreground stroke-card"
                  />
                ))}
            </g>
          )}

          <path
            d={`M${x(now)} ${stacked ? 18 : 2}V${machines.length * rowHeight + 4}`}
            className="stroke-foreground"
            strokeWidth={1.5}
          />
        </svg>
      )}
    </div>
  )
}

function Segment(props: {
  segment: RibbonSegment
  x: number
  y: number
  width: number
  patternId: string
  dimmed: boolean
  emphasized: boolean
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
