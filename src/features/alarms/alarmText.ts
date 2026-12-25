import { useTranslation } from 'react-i18next'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import type { Alarm, Symptom } from '@/model/desk'

/** An alarm in words. The title is what went wrong last, which is also the worst. */
export function useAlarmText(text: FactoryText) {
  const { t } = useTranslation()
  const format = useFormat()

  const title = ({ machineId, symptoms }: Pick<Alarm, 'machineId' | 'symptoms'>) => {
    if (machineId === null) return t('ribbon.wholeLine')
    const machine = text.machineName(machineId)
    const stop = symptoms.find(({ kind }) => kind === 'stopped')
    const main = stop ?? symptoms[0]
    switch (main?.kind) {
      case 'stopped':
        return t('alarm.title.stopped', { machine })
      case 'rejects':
        return t('alarm.title.rejects', { machine })
      case 'reading':
        return t('alarm.title.reading', {
          machine,
          reading: text.readingName(machineId, main.readingId),
        })
      case 'stations':
        return t('alarm.title.stations', { machine })
      default:
        return machine
    }
  }

  const symptom = (machineId: string | null, item: Symptom) => {
    switch (item.kind) {
      case 'stopped':
        return t(item.state === 'starved' ? 'alarm.symptom.starved' : 'alarm.symptom.stopped')
      case 'rejects':
        return t('alarm.symptom.rejects', { share: format.percent(item.share) })
      case 'stations':
        return t('alarm.symptom.stations', { out: item.out, all: item.of })
      case 'reading':
        return t(item.value > item.limit ? 'alarm.symptom.high' : 'alarm.symptom.low', {
          reading: text.readingName(machineId ?? '', item.readingId),
          value: text.readingValue(machineId ?? '', item.readingId, item.value),
          limit: text.readingValue(machineId ?? '', item.readingId, item.limit),
        })
    }
  }
  return { title, symptom }
}
