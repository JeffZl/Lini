import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Choice } from '@/components/Choice'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import { cn } from '@/lib/utils'
import type { Ledger } from '@/worker/messages'

type Span = keyof Ledger['reasons']

/** A Pareto chart: the reasons that cost the most time, and how much they add up to. */
export function ReasonChart({ reasons, text }: { reasons: Ledger['reasons']; text: FactoryText }) {
  const { t } = useTranslation()
  const format = useFormat()
  const [span, setSpan] = useState<Span>('shift')
  const totals = reasons[span]
  const all = totals.reduce((sum, { seconds }) => sum + seconds, 0)
  const cost = totals.reduce((sum, total) => sum + total.cost, 0)
  const longest = totals[0]?.seconds ?? 1

  return (
    <section className="bg-card flex flex-col gap-4 rounded-md border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t('downtime.chart.title')}</h2>
        <Choice
          label={t('downtime.chart.span')}
          value={span}
          onChange={setSpan}
          options={[
            { value: 'shift', label: t('downtime.chart.shift') },
            { value: 'all', label: t('downtime.chart.all') },
          ]}
        />
      </div>
      {totals.length === 0 ? (
        <p className="text-muted-foreground">{t('ribbon.noChains')}</p>
      ) : (
        <>
          <p className="text-base">
            {t('downtime.chart.total', { length: format.length(all) })}{' '}
            <span className="font-mono">{format.rupiah(cost)}</span>{' '}
            <span className="text-muted-foreground">{t('downtime.chart.estimate')}</span>
          </p>
          <ol className="flex flex-col gap-3">
            {totals.map(({ reasonId, planned, seconds, stops }, index) => {
              const soFar = totals
                .slice(0, index + 1)
                .reduce((sum, total) => sum + total.seconds, 0)
              return (
                <li
                  key={reasonId ?? 'none'}
                  className="grid items-center gap-x-4 gap-y-1 md:grid-cols-[11rem_minmax(0,1fr)_9rem]"
                >
                  <span className={reasonId ? 'font-medium' : 'text-muted-foreground'}>
                    {reasonId ? text.reasonName(reasonId) : t('downtime.noReason')}
                  </span>
                  <span className="block h-5" aria-hidden>
                    <span
                      className={cn(
                        'block h-full min-w-1 rounded-sm',
                        planned && 'bg-setup',
                        !planned && reasonId && 'bg-foreground',
                        !reasonId && 'border-foreground border border-dashed',
                      )}
                      style={{ width: `${(seconds / longest) * 100}%` }}
                    />
                  </span>
                  <span className="md:text-right">
                    <span className="font-mono">{format.length(seconds)}</span>
                    <span className="text-muted-foreground block text-xs">
                      {t('downtime.chart.detail', {
                        stops,
                        share: format.percent(soFar / all, 0),
                      })}
                    </span>
                  </span>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </section>
  )
}
