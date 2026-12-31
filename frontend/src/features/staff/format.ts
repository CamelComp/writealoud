import { useContext, useMemo } from 'react'
import { LocaleContext } from '../../app/i18n'
import { useTimeZone } from '../../app/timeZone'

// Dates and numbers in the site's language. Times are stored in UTC and shown in the time
// zone chosen in the profile panel, which every page with times names.

const LANGUAGE = { en: 'en-CA', fr: 'fr-CA', pt: 'pt-BR' } as const

export function useFormat() {
  const language = LANGUAGE[useContext(LocaleContext)]
  const timeZone = useTimeZone()
  return useMemo(() => {
    const day = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone })
    const moment = new Intl.DateTimeFormat(language, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    })
    const shortDay = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone })
    return {
      day: (iso: string) => day.format(new Date(iso)),
      shortDay: (iso: string) => shortDay.format(new Date(iso)),
      moment: (iso: string) => moment.format(new Date(iso)),
      number: (value: number, digits = 0) =>
        value.toLocaleString(language, {
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
        }),
      /** US dollars; cents of a cent for the small amounts one use costs. */
      usd: (value: number) =>
        value.toLocaleString(language, {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: value > 0 && value < 1 ? 4 : 2,
        }),
      /** A share from 0 to 1. */
      percent: (value: number) =>
        value.toLocaleString(language, { style: 'percent', maximumFractionDigits: 0 }),
    }
  }, [language, timeZone])
}
