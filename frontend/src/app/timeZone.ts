import { useSyncExternalStore } from 'react'

// The time zone the site shows times in, chosen in the profile panel and kept in this browser.
// Times are stored in UTC. A day is `YYYY-MM-DD`; days are counted in UTC, where all have 24 hours.

const KEY = 'writealoud.timeZone'
export const TIME_ZONES = ['America/Toronto', 'America/Sao_Paulo'] as const
export type TimeZone = (typeof TIME_ZONES)[number]

const listeners = new Set<() => void>()
let current: TimeZone | null = null

function saved(): TimeZone {
  try {
    const kept = localStorage.getItem(KEY)
    return TIME_ZONES.find((zone) => zone === kept) ?? TIME_ZONES[0]
  } catch {
    return TIME_ZONES[0]
  }
}

export function timeZone(): TimeZone {
  current ??= saved()
  return current
}

export function setTimeZone(next: TimeZone) {
  current = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Storage is blocked: it lasts until the page is left.
  }
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The time zone, drawing again when it changes. */
export const useTimeZone = () => useSyncExternalStore(subscribe, timeZone)

/** What a clock in the zone shows, as if it were UTC. */
function clock(instant: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone(),
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant)
  const of = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  return Date.UTC(of('year'), of('month') - 1, of('day'), of('hour'), of('minute'), of('second'))
}

const midnight = (day: string) => Date.parse(`${day}T00:00:00Z`)
const dayIn = (utc: number) => new Date(utc).toISOString().slice(0, 10)

export const isDay = (text: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(midnight(text))

/** The first instant of a day in the time zone. */
export function startOf(day: string): Date {
  const wanted = midnight(day)
  const near = wanted - (clock(wanted) - wanted)
  // Again from there: the clocks may change in between.
  return new Date(wanted - (clock(near) - near))
}

export const addDays = (day: string, count: number) => dayIn(midnight(day) + count * 86_400_000)

export const today = () => dayIn(clock(Math.floor(Date.now() / 1000) * 1000))
