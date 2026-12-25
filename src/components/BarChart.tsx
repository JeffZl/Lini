import { useState, type PointerEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface Bar {
  key: number
  value: number
  /** Drawn as a thick line across the bar. */
  mark?: number | null
  /** Under the bar. */
  name: string
}

interface BarChartProps {
  bars: readonly Bar[]
  /** For screen readers. The table next to a chart holds every number. */
  label: string
  /** For the numbers beside the scale. */
  tick: (value: number) => string
  caption: string
  /** Replaces the caption while a bar is pointed at. */
  describe: (index: number) => ReactNode
}

/** The next round number, so the scale is easy to read. */
function roundUp(value: number) {
  const size = 10 ** Math.floor(Math.log10(Math.max(1, value)))
  return ([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((step) => step * size >= value) ?? 10) * size
}

export function BarChart({ bars, label, tick, caption, describe }: BarChartProps) {
  const [pointed, setPointed] = useState<number>()
  const top = roundUp(Math.max(...bars.map(({ value, mark }) => Math.max(value, mark ?? 0))))
  // Sixteen hours do not fit under each other on a phone.
  const every = bars.length > 10 ? 2 : 1

  const point = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - left) / width) * bars.length)
    setPointed(Math.min(bars.length - 1, Math.max(0, index)))
  }

  return (
    <figure className="flex flex-col gap-4">
      <figcaption className="text-muted-foreground min-h-10 md:min-h-5">
        {pointed !== undefined && bars[pointed] ? (
          <span className="text-foreground">{describe(pointed)}</span>
        ) : (
          caption
        )}
      </figcaption>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2" role="img" aria-label={label}>
        <div className="text-muted-foreground flex h-44 flex-col justify-between text-right font-mono text-xs">
          {[top, top / 2, 0].map((value) => (
            <span key={value} className="-my-2">
              {tick(value)}
            </span>
          ))}
        </div>
        <div
          className="relative flex h-44 touch-pan-y"
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={(event) => {
            // A finger has left as soon as it is lifted, and the number should stay readable.
            if (event.pointerType === 'mouse') setPointed(undefined)
          }}
        >
          {[0, 50].map((from) => (
            <span key={from} className="absolute inset-x-0 border-t" style={{ top: `${from}%` }} />
          ))}
          <span className="border-muted-foreground absolute inset-x-0 bottom-0 border-t" />
          {bars.map(({ key, value, mark }, index) => (
            <span
              key={key}
              className={cn(
                'relative flex min-w-0 flex-1 items-end justify-center px-px',
                index === pointed && 'bg-accent',
              )}
            >
              <span
                className="bg-muted-foreground w-full max-w-9 rounded-t-sm"
                style={{ height: `${(value / top) * 100}%` }}
              />
              {typeof mark === 'number' && (
                <span
                  className="border-foreground absolute w-full max-w-12 border-t-2"
                  style={{ bottom: `${(mark / top) * 100}%` }}
                />
              )}
            </span>
          ))}
        </div>
        <span />
        <div className="text-muted-foreground flex pt-1 text-center text-xs">
          {bars.map(({ key, name }, index) => (
            <span key={key} className="min-w-0 flex-1">
              {index % every === 0 && name}
            </span>
          ))}
        </div>
      </div>
    </figure>
  )
}
