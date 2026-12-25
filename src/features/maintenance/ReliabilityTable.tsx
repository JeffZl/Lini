import { useTranslation } from 'react-i18next'
import { useCsv } from '@/features/reports/files'
import { MakingPast } from '@/features/reports/PeriodReport'
import { ReportTableView } from '@/features/reports/ReportTableView'
import { useCells } from '@/features/reports/tables'
import { useReport } from '@/features/reports/useReport'
import type { RunData } from '@/features/run/RunPage'
import { useFormat } from '@/lib/useFormat'
import type { Report } from '@/model/report'

/** MTBF and MTTR need more failures than one run has, so the past weeks count as well. */
export function ReliabilityTable(data: RunData) {
  const { report, ready, past } = useReport('week', null)
  if (!ready) return <MakingPast share={past?.share ?? 0} />
  return report && <Reliability report={report} {...data} />
}

function Reliability({ report, template, text }: RunData & { report: Report }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { word, units, first, column } = useCells()
  const saveCsv = useCsv(report, template.id)
  const length = (seconds: number | null) => ({
    text: seconds === null ? '-' : format.hours(seconds),
    raw: seconds === null ? null : Math.round(seconds / 60),
  })
  const minutes = t('report.minutes')
  const table = {
    id: 'reliability',
    title: t('maintenance.reliability'),
    note: `${t('maintenance.window')} ${t('report.inHours')}`,
    columns: [
      first(t('ribbon.columns.machine')),
      column(t('maintenance.failures')),
      column('MTBF', minutes),
      column('MTTR', minutes),
    ],
    rows: report.reliability.map(({ failures, mtbf, mttr }, row) => {
      const machineId = text.machineIds[row] ?? ''
      return {
        key: machineId,
        cells: [word(text.machineName(machineId)), units(failures), length(mtbf), length(mttr)],
      }
    }),
  }
  return (
    <div className="flex flex-col gap-3">
      <ReportTableView table={table} onDownload={saveCsv(table)} />
      <p className="text-muted-foreground max-w-prose">{t('maintenance.explain')}</p>
    </div>
  )
}
