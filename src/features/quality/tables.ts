import { useTranslation } from 'react-i18next'
import type { FactoryText } from '@/features/run/factory'
import { useCells, type ReportTable } from '@/features/reports/tables'
import { useFormat } from '@/lib/useFormat'
import type { Report } from '@/model/report'

/** The tables of the quality page, on the screen and as files. */
export function useQualityTables(report: Report, text: FactoryText) {
  const { t } = useTranslation()
  const format = useFormat()
  const { word, units, share, first, column } = useCells()
  const perDay = report.period === 'week'
  const rate = (good: number, rejected: number) =>
    share(good + rejected > 0 ? rejected / (good + rejected) : null)

  const overTime: ReportTable = {
    id: 'reject-rate',
    title: t(perDay ? 'quality.ratePerDay' : 'quality.ratePerHour'),
    columns: [
      first(t(perDay ? 'report.columns.day' : 'report.columns.hour')),
      column(t('quality.good'), text.finishedUnit),
      column(t('report.columns.rejected'), text.finishedUnit),
      column(t('quality.rate'), '%'),
    ],
    rows: report.bars.map(({ start, good, rejected }) => ({
      key: String(start),
      ...(perDay && { day: start }),
      cells: [
        word(perDay ? format.day(start) : format.time(start)),
        units(good),
        units(rejected),
        rate(good, rejected),
      ],
    })),
  }

  const machines: ReportTable = {
    id: 'rejects-by-machine',
    title: t('quality.machines'),
    columns: [
      first(t('ribbon.columns.machine')),
      column(t('quality.good')),
      column(t('report.columns.rejected')),
      column(t('quality.rate'), '%'),
    ],
    rows: report.machines.map(({ good, rejected }, row) => {
      const machineId = text.machineIds[row] ?? ''
      return {
        key: machineId,
        cells: [
          word(text.machineName(machineId)),
          word(text.pieces(machineId, good)),
          word(text.pieces(machineId, rejected)),
          rate(good, rejected),
        ],
      }
    }),
  }

  const defects: ReportTable = {
    id: 'reject-reasons',
    title: t('quality.defects'),
    columns: [
      first(t('report.columns.reason')),
      first(t('ribbon.columns.machine')),
      column(t('report.columns.rejected'), text.finishedUnit),
    ],
    rows: report.defects.map(({ machineId, defectId, units: amount }) => ({
      key: defectId,
      cells: [
        word(text.defectName(machineId, defectId)),
        word(text.machineName(machineId)),
        units(amount),
      ],
    })),
  }
  return { overTime, machines, defects }
}
