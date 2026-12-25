import { DownloadIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import type { Report } from '@/model/report'

interface DefectChartProps {
  report: Report
  text: FactoryText
  onDownload: () => void
}

/** A Pareto chart: what was wrong most often, and where. */
export function DefectChart({ report, text, onDownload }: DefectChartProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const { defects } = report
  const all = defects.reduce((sum, { units }) => sum + units, 0)
  const most = defects[0]?.units ?? 1
  return (
    <section className="bg-card flex flex-col gap-4 rounded-md border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('quality.defects')}</h2>
        {defects.length > 0 && (
          <Button variant="outline" onClick={onDownload}>
            <DownloadIcon aria-hidden />
            <span className="sr-only">{t('report.download')} </span>
            {t('report.csv')}
            <span className="sr-only"> {t('quality.defects')}</span>
          </Button>
        )}
      </div>
      {defects.length === 0 ? (
        <p className="text-muted-foreground">{t('quality.none')}</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {defects.map(({ machineId, defectId, units }, index) => {
            const soFar = defects.slice(0, index + 1).reduce((sum, item) => sum + item.units, 0)
            return (
              <li key={defectId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1">
                <span>
                  <span className="font-medium">{text.defectName(machineId, defectId)}</span>{' '}
                  <span className="text-muted-foreground">{text.machineName(machineId)}</span>
                </span>
                <span className="text-right">
                  <span className="font-mono">{text.finished(units)}</span>{' '}
                  <span className="text-muted-foreground inline-block min-w-28 text-xs">
                    {t('quality.cumulative', { share: format.percent(soFar / all, 0) })}
                  </span>
                </span>
                <span className="col-span-2 block h-3" aria-hidden>
                  <span
                    className="bg-foreground block h-full min-w-1 rounded-sm"
                    style={{ width: `${(units / most) * 100}%` }}
                  />
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
