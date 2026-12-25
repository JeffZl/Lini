import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Choice } from '@/components/Choice'
import { Notice } from '@/components/states/Notice'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import { reportPeriods, type Report, type ReportPeriod } from '@/model/report'
import { useReport } from './useReport'

export interface PeriodView {
  report: Report
  /** Such as "Fri 25 Dec 2026, morning shift". */
  periodName: string
  open: (period: ReportPeriod, at: number | null) => void
}

interface PeriodReportProps {
  first: ReportPeriod
  /** Next to the name of the period. */
  actions?: (view: PeriodView) => ReactNode
  children: (view: PeriodView) => ReactNode
}

/** Choosing a shift, day or week, for every page that reports on one. */
export function PeriodReport({ first, actions, children }: PeriodReportProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const message = useMessage()
  const [address, setAddress] = useSearchParams()
  const period = reportPeriods.find((item) => item === address.get('period')) ?? first
  // Without a moment it shows the newest period.
  const wanted = Number(address.get('at'))
  const at = Number.isInteger(wanted) && wanted > 0 ? wanted : null
  const { report, ready, past } = useReport(period, at)

  const open = (next: ReportPeriod, moment: number | null) => {
    setAddress({ period: next, ...(moment !== null && { at: String(moment) }) }, { replace: true })
  }

  if (!ready) return <MakingPast share={past?.share ?? 0} />
  return (
    <div className="flex max-w-6xl flex-col gap-4">
      {past?.failed && (
        <Notice kind="error" title={t('report.failed.title')} detail={t('report.failed.detail')} />
      )}
      <Choice
        label={t('report.period')}
        value={period}
        onChange={(next) => open(next, at)}
        options={reportPeriods.map((value) => ({ value, label: t(`report.periods.${value}`) }))}
      />
      {report ? (
        <Period
          view={{
            report,
            open,
            periodName:
              report.period === 'week'
                ? format.days(report.start, report.end - 1)
                : report.period === 'day'
                  ? format.date(report.start)
                  : t('run.day', {
                      day: format.date(report.start),
                      shift: message(report.shiftName ?? ''),
                    }),
          }}
          actions={actions}
        >
          {children}
        </Period>
      ) : (
        <Notice title={t('report.none.title')} detail={t('report.none.detail')} />
      )}
    </div>
  )
}

function Period({
  view,
  actions,
  children,
}: Pick<PeriodReportProps, 'children'> & {
  view: PeriodView
  actions: PeriodReportProps['actions']
}) {
  const { t } = useTranslation()
  const { open, periodName } = view
  const { period, previousAt, nextAt, ongoing } = view.report
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label={t(`report.previous.${period}`)}
            disabled={previousAt === null}
            onClick={() => open(period, previousAt)}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={t(`report.next.${period}`)}
            disabled={nextAt === null}
            onClick={() => open(period, nextAt)}
          >
            <ChevronRightIcon aria-hidden />
          </Button>
          <h2
            className="px-2 text-lg font-semibold max-md:order-first max-md:w-full max-md:px-0"
            aria-live="polite"
          >
            {periodName}
          </h2>
          {nextAt !== null && (
            <Button variant="ghost" onClick={() => open(period, null)}>
              {t('report.newest')}
            </Button>
          )}
        </div>
        {actions?.(view)}
      </div>
      {ongoing && <p className="text-muted-foreground">{t('report.ongoing')}</p>}
      {children(view)}
    </>
  )
}

/** The first visit makes eight weeks of past data. */
export function MakingPast({ share }: { share: number }) {
  const { t } = useTranslation()
  const format = useFormat()
  return (
    <div className="flex max-w-md flex-col gap-2">
      <p className="text-base">{t('report.making')}</p>
      <div
        role="progressbar"
        aria-label={t('report.making')}
        aria-valuenow={Math.round(share * 100)}
        className="border-muted-foreground bg-card h-3 rounded-sm border"
      >
        <span className="bg-foreground block h-full" style={{ width: `${share * 100}%` }} />
      </div>
      <p className="text-muted-foreground font-mono">{format.percent(share, 0)}</p>
    </div>
  )
}
