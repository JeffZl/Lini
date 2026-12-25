import { useId, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { StatePatterns } from '@/components/floor/StatePatterns'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useElementWidth } from '@/lib/useElementWidth'
import { useFormat } from '@/lib/useFormat'
import { measureWith, useFontLoads, wrapText } from '@/lib/wrapText'
import { ChainList } from './ChainList'
import {
  between,
  timeTicks,
  nearestStop,
  recentWindow,
  stopsInChain,
  upTo,
  type RibbonMachine,
  type StopChain,
} from './ribbon'
import { RibbonTable } from './RibbonTable'
import { barHeight, Segment } from './Segment'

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
const axisHeight = 24
/** How far from a stop a tap still counts, in pixels. */
const tapReach = 22
const nameFont = '500 14px Barlow, "Noto Sans SC Variable", system-ui, sans-serif'

export function StateRibbon(props: StateRibbonProps) {
  const { t } = useTranslation()
  const [asTable, setAsTable] = useState(false)
  const [wholeShift, setWholeShift] = useState(false)

  const shift = { start: props.start, end: props.end }
  const known = upTo(props.machines, props.now)
  const inShift = between(known, shift.start)
  const chains = props.chains.filter(({ id }) => stopsInChain(inShift, id).length > 0)

  // Choosing an older problem from the list shows it, wherever it is.
  const recent = recentWindow(shift, props.now)
  const { selectedChainId } = props
  const outside =
    selectedChainId !== undefined &&
    stopsInChain(between(known, recent.start), selectedChainId).length === 0
  const window = wholeShift || outside ? shift : recent
  const choices = [
    { label: t('ribbon.recent'), whole: false },
    { label: t('ribbon.wholeShift'), whole: true },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {!asTable && (
            <div role="group" aria-label={t('ribbon.window')} className="flex">
              {choices.map(({ label, whole }) => {
                const active = (window === shift) === whole
                return (
                  <Button
                    key={label}
                    variant="outline"
                    aria-pressed={active}
                    className={cn(
                      whole ? 'rounded-l-none border-l-0' : 'rounded-r-none',
                      active &&
                        'bg-foreground text-background hover:bg-foreground/90 hover:text-background',
                    )}
                    onClick={() => {
                      setWholeShift(whole)
                      if (!whole && outside) props.onSelectChain(undefined)
                    }}
                  >
                    {label}
                  </Button>
                )
              })}
            </div>
          )}
          <Button variant="outline" onClick={() => setAsTable(!asTable)}>
            {asTable ? t('ribbon.showRibbon') : t('ribbon.showTable')}
          </Button>
        </div>
        {asTable ? (
          <RibbonTable {...props} chains={chains} machines={inShift} />
        ) : (
          <RibbonChart
            {...props}
            {...window}
            chains={chains}
            machines={between(known, window.start)}
          />
        )}
      </div>
      <ChainList {...props} chains={chains} machines={known} />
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
    const chosen = stop?.chainId ?? undefined
    onSelectChain(chosen === selectedChainId ? undefined : chosen)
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

          {timeTicks(start, end, chartWidth).map((time) => {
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

          {now <= end && (
            <path
              d={`M${x(now)} ${stacked ? 18 : 2}V${machines.length * rowHeight + 4}`}
              className="stroke-foreground"
              strokeWidth={1.5}
            />
          )}

          {/* Last, so that no line runs through a name. */}
          {machines.map((machine, row) => (
            <text
              key={machine.id}
              x={0}
              y={stacked ? row * rowHeight + 15 : row * rowHeight + rowHeight / 2}
              dominantBaseline={stacked ? undefined : 'central'}
              strokeWidth={5}
              className="fill-foreground stroke-card text-sm font-medium [paint-order:stroke]"
            >
              {wrapText(machine.name, stacked ? width : nameWidth - 12, 1, measureName)[0]}
            </text>
          ))}
        </svg>
      )}
    </div>
  )
}
