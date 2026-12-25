import { useTranslation } from 'react-i18next'
import { BarChart } from '@/components/BarChart'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import type { ReportBar } from '@/model/report'

interface OutputChartProps {
  bars: readonly ReportBar[]
  perDay: boolean
  text: FactoryText
  label: string
}

/** Good output of each hour or day. */
export function OutputChart({ bars, perDay, text, label }: OutputChartProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const hasTarget = bars.some(({ target }) => target !== null)
  return (
    <BarChart
      label={label}
      caption={t(hasTarget ? 'report.chartTarget' : 'report.chart', { unit: text.finishedUnit })}
      tick={(value) => format.number(value)}
      bars={bars.map(({ start, good, target }) => ({
        key: start,
        value: good,
        mark: target,
        name: perDay ? format.weekday(start) : format.hour(start),
      }))}
      describe={(index) => {
        const bar = bars[index]
        return (
          bar &&
          t('report.pointed', {
            name: perDay ? format.day(bar.start) : format.time(bar.start),
            good: text.finished(bar.good),
            oee: format.share(bar.oee),
          })
        )
      }}
    />
  )
}
