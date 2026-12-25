import { useTranslation } from 'react-i18next'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import type { MachineTotals, Oee, Report, ReportFigures } from '@/model/report'

/** One table, for the screen, the PDF and the CSV file alike. */
export interface ReportTable {
  id: string
  title: string
  note?: string
  /** Scrolls sideways on a phone, with the names staying in sight. */
  wide?: boolean
  columns: { label: string; /** With its unit, for CSV. */ file: string; numeric: boolean }[]
  rows: Row[]
}

export interface Row {
  key: string
  cells: Cell[]
  /** Leads to the report of this day. */
  day?: number
}

export interface Cell {
  /** As people read it. */
  text: string
  /** As a spreadsheet wants it. */
  raw: string | number | null
  /** Shows its calculation when tapped. */
  oee?: Oee
}

const lostStates = ['starved', 'blocked', 'down', 'setup'] as const

/** Values as people read them, and as a spreadsheet wants them. */
export function useCells() {
  const format = useFormat()
  const word = (value: string): Cell => ({ text: value, raw: value })
  const units = (value: number): Cell => ({ text: format.number(value), raw: Math.round(value) })
  const share = (value: number | null): Cell => ({
    text: format.share(value),
    raw: value === null ? null : Math.round(value * 1000) / 10,
  })
  const length = (seconds: number): Cell => ({
    text: format.hours(seconds),
    raw: Math.round(seconds / 60),
  })
  const money = (value: number): Cell => ({
    text: format.rupiah(value),
    raw: Math.round(value / 1000) * 1000,
  })
  const first = (label: string) => ({ label, file: label, numeric: false })
  const column = (label: string, unit = '') => ({
    label,
    file: unit ? `${label} (${unit})` : label,
    numeric: true,
  })
  return { word, units, share, length, money, first, column }
}

export function useReportTables(report: Report, text: FactoryText): ReportTable[] {
  const { t } = useTranslation()
  const format = useFormat()

  const { word, units, share, length, money, first, column } = useCells()
  const minutes = t('report.minutes')

  const { figures, before, period } = report
  const figure = (key: string, label: string, value: (of: ReportFigures) => Cell): Row => ({
    key,
    cells: [word(label), value(figures), before ? value(before) : { text: '-', raw: null }],
  })
  const rejectShare = (of: ReportFigures) =>
    of.good + of.rejected > 0 ? of.rejected / (of.good + of.rejected) : null

  return [
    {
      id: 'figures',
      title: t('report.tables.figures'),
      columns: [
        first(t('report.columns.figure')),
        column(t('report.selected')),
        column(t('report.before')),
      ],
      rows: [
        figure('good', t('report.figures.good', { unit: text.finishedUnit }), (of) =>
          units(of.good),
        ),
        figure('target', t('report.figures.target', { unit: text.finishedUnit }), (of) =>
          units(of.target),
        ),
        figure('oee', t('report.figures.oee'), ({ oee }) => ({ ...share(oee.value), oee })),
        figure('rejected', t('report.figures.rejected'), (of) => share(rejectShare(of))),
        figure('stopped', t('report.figures.stopped'), (of) => ({
          ...length(of.stopped),
          raw: format.hours(of.stopped),
        })),
        figure('cost', t('report.figures.cost'), (of) => money(of.cost)),
        figure('done', t('report.figures.ordersDone'), (of) => units(of.ordersDone)),
        figure('late', t('report.figures.ordersLate'), (of) => units(of.ordersLate)),
      ],
    },
    {
      id: 'output',
      title: t(period === 'week' ? 'report.tables.perDay' : 'report.tables.perHour'),
      columns: [
        first(t(period === 'week' ? 'report.columns.day' : 'report.columns.hour')),
        column(t('report.columns.good'), text.finishedUnit),
        ...(period === 'week' ? [column(t('report.columns.target'), text.finishedUnit)] : []),
        column(t('oee.name'), '%'),
      ],
      rows: report.bars.map(({ start, good, target, oee }) => ({
        key: String(start),
        ...(period === 'week' && { day: start }),
        cells: [
          word(period === 'week' ? format.day(start) : format.time(start)),
          units(good),
          ...(target === null ? [] : [units(target)]),
          share(oee),
        ],
      })),
    },
    {
      id: 'machines',
      title: t('report.tables.machines'),
      note: t('report.inHours'),
      wide: true,
      columns: [
        first(t('ribbon.columns.machine')),
        column(t('state.name.running'), minutes),
        ...lostStates.map((state) => column(t(`state.name.${state}`), minutes)),
        column(t('report.columns.good')),
        column(t('report.columns.rejected'), '%'),
      ],
      rows: report.machines.map((totals: MachineTotals, row) => {
        const machineId = text.machineIds[row] ?? ''
        const { amount, unit } = text.output(row, totals.good)
        const made = totals.good + totals.rejected
        return {
          key: machineId,
          cells: [
            word(text.machineName(machineId)),
            length(totals.states.running),
            ...lostStates.map((state) => length(totals.states[state])),
            word(`${amount} ${unit}`),
            share(made > 0 ? totals.rejected / made : null),
          ],
        }
      }),
    },
    {
      id: 'reasons',
      title: t('downtime.chart.title'),
      note: t('report.inHours'),
      columns: [
        first(t('report.columns.reason')),
        column(t('report.columns.stops')),
        column(t('ribbon.columns.length'), minutes),
        column(t('report.columns.cost'), 'Rp'),
      ],
      rows: report.reasons.map(({ reasonId, stops, seconds, cost }) => ({
        key: reasonId ?? 'none',
        cells: [
          word(reasonId ? text.reasonName(reasonId) : t('downtime.noReason')),
          units(stops),
          length(seconds),
          money(cost),
        ],
      })),
    },
  ]
}
