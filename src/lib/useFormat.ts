import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { defaultLanguage, isLanguage, languageTags } from '@/i18n/languages'

const day = 24 * 3600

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
    const rupiah = new Intl.NumberFormat(tag, {
      style: 'currency',
      currency: 'IDR',
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: 0,
    })
    const date = new Intl.DateTimeFormat(tag, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
    const range = new Intl.DateTimeFormat(tag, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
    const weekday = new Intl.DateTimeFormat(tag, { weekday: 'short', timeZone: 'UTC' })
    const percent = (share: number, digits = 1) =>
      new Intl.NumberFormat(tag, { style: 'percent', maximumFractionDigits: digits }).format(share)
    const exact = new Intl.NumberFormat(tag, {
      style: 'percent',
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })
    const minutes = (seconds: number) => t('format.minutes', { value: Math.round(seconds / 60) })
    return {
      /** Money is always an estimate here, so it is rounded to thousands. */
      rupiah: (amount: number) => rupiah.format(Math.round(amount / 1000) * 1000),
      percent,
      /** Missing data is never shown as 0%. */
      share: (value: number | null) => (value === null ? '-' : exact.format(value)),
      /** Hours and minutes in little room, such as 61:36. */
      hours: (seconds: number) => {
        const all = Math.round(seconds / 60)
        return `${Math.floor(all / 60)}:${String(all % 60).padStart(2, '0')}`
      },
      /** A time of day, with the date when that is not today. */
      moment: (seconds: number, now: number) =>
        Math.floor(seconds / day) === Math.floor(now / day)
          ? clock.format(seconds * 1000)
          : `${calendar.format(seconds * 1000)} ${clock.format(seconds * 1000)}`,
      /** Minutes, or hours and minutes. */
      length: (seconds: number) => {
        const all = Math.round(seconds / 60)
        return all < 60
          ? minutes(seconds)
          : t('format.hours', { hours: Math.floor(all / 60), minutes: all % 60 })
      },
      /** The simulated date. */
      day: (seconds: number) => calendar.format(seconds * 1000),
      date: (seconds: number) => date.format(seconds * 1000),
      days: (from: number, to: number) => range.formatRange(from * 1000, to * 1000),
      weekday: (seconds: number) => weekday.format(seconds * 1000),
      /** The hour on its own, for the scale of a chart. */
      hour: (seconds: number) => String(Math.floor(seconds / 3600) % 24).padStart(2, '0'),
      number: (value: number, digits = 0) =>
        new Intl.NumberFormat(tag, {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }).format(value),
      /** Simulated seconds, as a time of day. */
      time: (seconds: number) => clock.format(seconds * 1000),
      minutes,
    }
  }, [language, t])
}
