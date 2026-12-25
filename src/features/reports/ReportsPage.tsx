import { FileTextIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RibbonPreview } from '@/components/ribbon/RibbonPreview'
import { Button } from '@/components/ui/button'
import { OeeValue } from '@/features/oee/OeeValue'
import { RunPage, type RunData } from '@/features/run/RunPage'
import { useFormat } from '@/lib/useFormat'
import type { Oee } from '@/model/report'
import { download } from './csv'
import { fileName, useCsv } from './files'
import { OutputChart } from './OutputChart'
import { PeriodReport, type PeriodView } from './PeriodReport'
import { ReportTableView } from './ReportTableView'
import { useReportTables } from './tables'

export function ReportsPage() {
  const { t } = useTranslation()
  return <RunPage title={t('pages.reports.title')}>{(data) => <Reports {...data} />}</RunPage>
}

const Reports = (data: RunData) => (
  <PeriodReport first="week" actions={(view) => <PdfButton {...data} {...view} />}>
    {(view) => <ReportView {...data} {...view} />}
  </PeriodReport>
)

type ReportViewProps = RunData & PeriodView

type PdfState = 'idle' | 'busy' | 'failed'

function PdfButton({ report, periodName, template, text }: ReportViewProps) {
  const { t, i18n } = useTranslation()
  const tables = useReportTables(report, text)
  const [pdf, setPdf] = useState<PdfState>('idle')
  const { period } = report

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
      download(`${fileName(report, template.id)}.pdf`, content, 'application/pdf')
      setPdf('idle')
    } catch (error) {
      console.error('The PDF could not be made:', error)
      setPdf('failed')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {pdf === 'failed' && <p role="alert">{t('report.pdfFailed')}</p>}
      <Button disabled={pdf === 'busy'} onClick={() => void savePdf()}>
        <FileTextIcon aria-hidden />
        {t(pdf === 'busy' ? 'report.pdfBusy' : 'report.pdf')}
      </Button>
    </div>
  )
}

function ReportView({ report, periodName, open, template, text, steady }: ReportViewProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const tables = useReportTables(report, text)
  const saveCsv = useCsv(report, template.id)
  const { period, start, end } = report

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
