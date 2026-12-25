import { ChevronLeftIcon, ChevronRightIcon, FileTextIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Choice } from '@/components/Choice'
import { RibbonPreview } from '@/components/ribbon/RibbonPreview'
import { Notice } from '@/components/states/Notice'
import { Button } from '@/components/ui/button'
import { OeeValue } from '@/features/oee/OeeValue'
import { RunPage, type RunData } from '@/features/run/RunPage'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import { reportPeriods, type Oee, type Report, type ReportPeriod } from '@/model/report'
import { download, toCsv } from './csv'
import { OutputChart } from './OutputChart'
import { ReportTableView } from './ReportTableView'
import { useReportTables, type ReportTable } from './tables'
import { useReport } from './useReport'

export function ReportsPage() {
  const { t } = useTranslation()
  return <RunPage title={t('pages.reports.title')}>{(data) => <Reports {...data} />}</RunPage>
}

function Reports(data: RunData) {
  const { t } = useTranslation()
  const [address, setAddress] = useSearchParams()
  const period = reportPeriods.find((item) => item === address.get('period')) ?? 'week'
  // Without a moment it shows the newest period.
  const wanted = Number(address.get('at'))
  const at = Number.isInteger(wanted) && wanted > 0 ? wanted : null
  const { report, ready, past } = useReport(period, at)

  const open = (next: ReportPeriod, moment: number | null) => {
    setAddress({ period: next, ...(moment !== null && { at: String(moment) }) }, { replace: true })
  }

  if (!ready) return <Making share={past?.share ?? 0} />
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
        <ReportView {...data} report={report} open={open} />
      ) : (
        <Notice title={t('report.none.title')} detail={t('report.none.detail')} />
      )}
    </div>
  )
}

/** The first visit makes eight weeks of past data. */
function Making({ share }: { share: number }) {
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

type PdfState = 'idle' | 'busy' | 'failed'

function ReportView(
  props: RunData & {
    report: Report
    open: (period: ReportPeriod, at: number | null) => void
  },
) {
  const { report, open, template, text, steady } = props
  const { t, i18n } = useTranslation()
  const format = useFormat()
  const message = useMessage()
  const tables = useReportTables(report, text)
  const [pdf, setPdf] = useState<PdfState>('idle')
  const { period, start, end, previousAt, nextAt } = report

  const periodName =
    period === 'week'
      ? format.days(start, end - 1)
      : period === 'day'
        ? format.date(start)
        : t('run.day', { day: format.date(start), shift: message(report.shiftName ?? '') })
  const fileName = [
    'lini',
    template.id,
    period,
    new Date(start * 1000).toISOString().slice(0, 10),
    ...(period === 'shift' ? [format.time(start).replace(/\D/, '')] : []),
  ].join('-')

  const saveCsv = (table: ReportTable) => () => {
    const csv = toCsv(table, i18n.language === 'id')
    download(`${fileName}-${table.id}.csv`, csv, 'text/csv;charset=utf-8')
  }
  const savePdf = async () => {
    setPdf('busy')
    try {
      const { makePdf } = await import('./pdf')
      const content = await makePdf({
        factory: `Lini, ${text.name}`,
        title: t(`report.titles.${period}`),
        period: report.ongoing ? `${periodName} (${t('report.soFar')})` : periodName,
        mark: t('report.simulated'),
        notes: [
          t('report.howOee', { machine: text.machineName(template.bottleneck) }),
          t('downtime.howCost'),
        ],
        tables,
        bars: report.bars,
        chinese: i18n.language === 'zh',
      })
      download(`${fileName}.pdf`, content, 'application/pdf')
      setPdf('idle')
    } catch (error) {
      console.error('The PDF could not be made:', error)
      setPdf('failed')
    }
  }

  const renderOee = (oee: Oee, column: number) => (
    <OeeValue
      oee={oee}
      scope={column === 1 ? periodName : t(`report.previous.${period}`)}
      template={template}
      text={text}
    />
  )
  const [figures, output, machines, reasons] = tables
  if (!figures || !output || !machines || !reasons) return null
  const table = {
    onOpenDay: (day: number) => open('day', day),
    renderOee,
    empty: t('downtime.none.title'),
  }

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
        <Button disabled={pdf === 'busy'} onClick={() => void savePdf()}>
          <FileTextIcon aria-hidden />
          {t(pdf === 'busy' ? 'report.pdfBusy' : 'report.pdf')}
        </Button>
      </div>
      {pdf === 'failed' && <p role="alert">{t('report.pdfFailed')}</p>}
      {report.ongoing && <p className="text-muted-foreground">{t('report.ongoing')}</p>}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <ReportTableView table={figures} onDownload={saveCsv(figures)} {...table}>
          <p className="flex flex-wrap items-baseline gap-x-3">
            <OeeValue
              oee={report.figures.oee}
              scope={periodName}
              template={template}
              text={text}
              className="text-2xl font-medium"
            />
            <span className="text-muted-foreground text-base">{t('report.lineOee')}</span>
          </p>
        </ReportTableView>
        <ReportTableView table={output} onDownload={saveCsv(output)} {...table}>
          {report.bars.length > 0 && (
            <OutputChart
              key={`${period}-${start}`}
              bars={report.bars}
              perDay={period === 'week'}
              text={text}
              label={output.title}
            />
          )}
        </ReportTableView>
      </div>
      {report.ribbon && (
        <section className="bg-card flex flex-col gap-3 rounded-md border p-4">
          <h2 className="text-lg font-semibold">{t('run.ribbonTitle')}</h2>
          <RibbonPreview
            start={start}
            end={end}
            label={t('ribbon.label', { start: format.time(start), end: format.time(end) })}
            machines={text.ribbon({ machines: report.ribbon }).map((machine) => ({
              ...machine,
              segments: machine.segments.map((segment) => ({
                ...segment,
                end: Math.min(segment.end, steady.time),
              })),
            }))}
          />
        </section>
      )}
      <ReportTableView table={machines} onDownload={saveCsv(machines)} {...table} />
      <ReportTableView table={reasons} onDownload={saveCsv(reasons)} {...table} />
      <p className="text-muted-foreground max-w-prose">
        {t('report.howOee', { machine: text.machineName(template.bottleneck) })}{' '}
        {t('downtime.howCost')}
      </p>
    </>
  )
}
