import { useTranslation } from 'react-i18next'
import type { Report } from '@/model/report'
import { download, toCsv } from './csv'
import type { ReportTable } from './tables'

/** Without the ending, so each table can add its own name. */
export const fileName = ({ period, start }: Report, factoryId: string) => {
  const moment = new Date(start * 1000).toISOString()
  return [
    'lini',
    factoryId,
    period,
    moment.slice(0, 10),
    ...(period === 'shift' ? [moment.slice(11, 16).replace(':', '')] : []),
  ].join('-')
}

export function useCsv(report: Report, factoryId: string) {
  const { i18n } = useTranslation()
  return (table: ReportTable) => () => {
    const csv = toCsv(table, i18n.language === 'id')
    download(`${fileName(report, factoryId)}-${table.id}.csv`, csv, 'text/csv;charset=utf-8')
  }
}
