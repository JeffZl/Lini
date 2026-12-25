import { useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import { cn } from '@/lib/utils'
import type { ReportBar } from '@/model/report'

interface OutputChartProps {
  bars: readonly ReportBar[]
  perDay: boolean
  text: FactoryText
  label: string
}

/** The next round number, so the scale is easy to read. */
function roundUp(value: number) {
  const size = 10 ** Math.floor(Math.log10(Math.max(1, value)))
  return ([1, 1.5, 2, 3, 4, 5, 6, 8, 10].find((step) => step * size >= value) ?? 10) * size
}

/** Good output of each hour or day. The table next to it holds every number. */
export function OutputChart({ bars, perDay, text, label }: OutputChartProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const [pointed, setPointed] = useState<number>()
  const top = roundUp(Math.max(...bars.map(({ good, target }) => Math.max(good, target ?? 0))))
  const name = ({ start }: ReportBar) => (perDay ? format.day(start) : format.time(start))
  const hasTarget = bars.some(({ target }) => target !== null)
  // Sixteen hours do not fit under each other on a phone.
  const every = bars.length > 10 ? 2 : 1

  const point = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - left) / width) * bars.length)
    setPointed(Math.min(bars.length - 1, Math.max(0, index)))
  }
  const shown = pointed === undefined ? undefined : bars[pointed]

  return (
    <figure className="flex flex-col gap-4">
      <figcaption className="text-muted-foreground min-h-10 md:min-h-5">
        {shown ? (
          <span className="text-foreground">
            {t('report.pointed', {
              name: name(shown),
              good: text.finished(shown.good),
              oee: format.share(shown.oee),
            })}
          </span>
        ) : (
          t(hasTarget ? 'report.chartTarget' : 'report.chart', { unit: text.finishedUnit })
        )}
      </figcaption>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2" role="img" aria-label={label}>
        <div className="text-muted-foreground flex h-44 flex-col justify-between text-right font-mono text-xs">
          {[top, top / 2, 0].map((value) => (
            <span key={value} className="-my-2">
              {format.number(value)}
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
          {bars.map((bar, index) => (
            <span
              key={bar.start}
              className={cn(
                'relative flex min-w-0 flex-1 items-end justify-center px-px',
                index === pointed && 'bg-accent',
              )}
            >
              <span
                className="bg-muted-foreground w-full max-w-9 rounded-t-sm"
                style={{ height: `${(bar.good / top) * 100}%` }}
              />
              {bar.target !== null && (
                <span
                  className="border-foreground absolute w-full max-w-12 border-t-2"
                  style={{ bottom: `${(bar.target / top) * 100}%` }}
                />
              )}
            </span>
          ))}
        </div>
        <span />
        <div className="text-muted-foreground flex pt-1 text-center text-xs">
          {bars.map((bar, index) => (
            <span key={bar.start} className="min-w-0 flex-1">
              {index % every === 0 && (perDay ? format.weekday(bar.start) : format.hour(bar.start))}
            </span>
          ))}
        </div>
      </div>
    </figure>
  )
}
