import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { BarChart } from '@/components/BarChart'
import { Button } from '@/components/ui/button'
import { useCsv } from '@/features/reports/files'
import { PeriodReport, type PeriodView } from '@/features/reports/PeriodReport'
import { ReportTableView } from '@/features/reports/ReportTableView'
import { RoleNote } from '@/features/run/RoleMenu'
import { RunPage, type RunData } from '@/features/run/RunPage'
import { useFormat } from '@/lib/useFormat'
import type { ReportFigures } from '@/model/report'
import { mayDo } from '@/model/roles'
import { DefectChart } from './DefectChart'
import { RecordRejects } from './RecordRejects'
import { useQualityTables } from './tables'

export function QualityPage() {
  const { t } = useTranslation()
  return <RunPage title={t('pages.quality.title')}>{(data) => <Quality {...data} />}</RunPage>
}

function Quality(data: RunData) {
  const { t } = useTranslation()
  const [address] = useSearchParams()
  const [recording, setRecording] = useState(address.has('machine'))
  const allowed = mayDo(data.live.role, 'inspect')
  return (
    <div className="flex max-w-6xl flex-col gap-4">
      <RoleNote permission="inspect" role={data.live.role} />
      {allowed &&
        (recording ? (
          <RecordRejects {...data} onClose={() => setRecording(false)} />
        ) : (
          <Button
            className="self-start"
            disabled={data.live.readOnly}
            onClick={() => setRecording(true)}
          >
            {t('quality.record.open')}
          </Button>
        ))}
      <PeriodReport first="shift">{(view) => <QualityView {...data} {...view} />}</PeriodReport>
    </div>
  )
}

const rateOf = ({ good, rejected }: Pick<ReportFigures, 'good' | 'rejected'>) =>
  good + rejected > 0 ? rejected / (good + rejected) : null

function QualityView({ report, open, template, text }: RunData & PeriodView) {
  const { t } = useTranslation()
  const format = useFormat()
  const saveCsv = useCsv(report, template.id)
  const { overTime, machines, defects } = useQualityTables(report, text)
  const { figures, before, bars, period, start } = report
  const rate = rateOf(figures)
  const perDay = period === 'week'
  const openDay = (day: number) => open('day', day)

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="bg-card flex flex-col gap-3 rounded-md border p-4">
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-mono text-2xl font-medium">{format.share(rate)}</span>
              <span className="text-muted-foreground text-base">{t('quality.share')}</span>
            </p>
            <p>
              {t('quality.compared', {
                good: text.finished(figures.good),
                rejected: text.finished(figures.rejected),
              })}{' '}
              {before && (
                <span className="text-muted-foreground">
                  {t('quality.beforeShare', { share: format.share(rateOf(before)) })}
                </span>
              )}
            </p>
            <div className="flex h-5 gap-0.5" aria-hidden>
              <span
                className="bg-running rounded-l-sm"
                style={{ width: `${(1 - (rate ?? 0)) * 100}%` }}
              />
              <span className="bg-foreground flex-1 rounded-r-sm" />
            </div>
          </section>
          <DefectChart report={report} text={text} onDownload={saveCsv(defects)} />
        </div>
        <ReportTableView table={overTime} onDownload={saveCsv(overTime)} onOpenDay={openDay}>
          {bars.length > 0 && (
            <BarChart
              key={`${period}-${start}`}
              label={overTime.title}
              caption={t('quality.chart')}
              tick={(value) => format.percent(value / 100)}
              bars={bars.map((bar) => ({
                key: bar.start,
                value: (rateOf(bar) ?? 0) * 100,
                name: perDay ? format.weekday(bar.start) : format.hour(bar.start),
              }))}
              describe={(index) => {
                const bar = bars[index]
                return (
                  bar &&
                  t('quality.pointed', {
                    name: perDay ? format.day(bar.start) : format.time(bar.start),
                    share: format.share(rateOf(bar)),
                    rejected: text.finished(bar.rejected),
                  })
                )
              }}
            />
          )}
        </ReportTableView>
      </div>
      <ReportTableView table={machines} onDownload={saveCsv(machines)} />
      <p className="text-muted-foreground max-w-prose">
        {t('quality.how', { unit: text.finishedUnit })}
      </p>
    </>
  )
}
