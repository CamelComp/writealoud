import { startOf } from '../study/filters'

/** Whole days as `YYYY-MM-DD`, both included. */
export interface Period {
  from: string
  to: string
}

export function dayOf(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

/** Weeks start on Monday. */
export function periods(today: Date): Record<'week' | 'month' | 'lastMonth', Period> {
  const [year, month, day] = [today.getFullYear(), today.getMonth(), today.getDate()]
  const monday = new Date(year, month, day - ((today.getDay() + 6) % 7))
  const to = dayOf(today)
  return {
    week: { from: dayOf(monday), to },
    month: { from: dayOf(new Date(year, month, 1)), to },
    lastMonth: { from: dayOf(new Date(year, month - 1, 1)), to: dayOf(new Date(year, month, 0)) },
  }
}

/** The period of an address; the month so far when it has none, or half of one. */
export function readPeriod(params: URLSearchParams, today: Date): Period {
  const { from, to } = { from: params.get('from') ?? '', to: params.get('to') ?? '' }
  const month = periods(today).month
  const day = /^\d{4}-\d{2}-\d{2}$/
  const good = (value: string) => day.test(value) && !Number.isNaN(startOf(value).getTime())
  if (good(from) && good(to) && from <= to) return { from, to }
  return month
}

export function daysIn({ from, to }: Period): string[] {
  const days = []
  for (const date = startOf(from); dayOf(date) <= to; date.setDate(date.getDate() + 1))
    days.push(dayOf(date))
  return days
}
