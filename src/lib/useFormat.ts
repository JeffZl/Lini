import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { defaultLanguage, isLanguage, languageTags } from '@/i18n/languages'

/** Numbers and simulated times, written the way the chosen language writes them. */
export function useFormat() {
  const { t, i18n } = useTranslation()
  const language = isLanguage(i18n.language) ? i18n.language : defaultLanguage

  return useMemo(() => {
    const tag = languageTags[language]
    const clock = new Intl.DateTimeFormat(tag, {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone: 'UTC',
    })
    const calendar = new Intl.DateTimeFormat(tag, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    })
    return {
      /** The simulated date. */
      day: (seconds: number) => calendar.format(seconds * 1000),
      number: (value: number, digits = 0) =>
        new Intl.NumberFormat(tag, {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }).format(value),
      /** Simulated seconds, as a time of day. */
      time: (seconds: number) => clock.format(seconds * 1000),
      minutes: (seconds: number) => t('format.minutes', { value: Math.round(seconds / 60) }),
    }
  }, [language, t])
}
