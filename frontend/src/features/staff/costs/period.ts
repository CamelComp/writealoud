import { addDays, isDay } from '../../../app/timeZone'

/** Whole days as `YYYY-MM-DD`, both included. */
export interface Period {
  from: string
  to: string
}

/** Weeks start on Monday. */
export function periods(today: string): Record<'week' | 'month' | 'lastMonth', Period> {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
  const first = `${today.slice(0, 8)}01`
  const lastDay = addDays(first, -1)
  return {
    week: { from: addDays(today, -((weekday + 6) % 7)), to: today },
    month: { from: first, to: today },
    lastMonth: { from: `${lastDay.slice(0, 8)}01`, to: lastDay },
  }
}

/** The period of an address; the month so far when it has none, or half of one. */
export function readPeriod(params: URLSearchParams, today: string): Period {
  const { from, to } = { from: params.get('from') ?? '', to: params.get('to') ?? '' }
  if (isDay(from) && isDay(to) && from <= to) return { from, to }
  return periods(today).month
}

export function daysIn({ from, to }: Period): string[] {
  const days = []
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
  return days
}
