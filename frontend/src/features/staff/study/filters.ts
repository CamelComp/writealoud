import type { StaffAddress } from '../address'

// The filters every screen of the study shares, kept in the address so they survive opening a
// document, going back, reloading and changing tabs. Only codes, dates and fixed values go there.

export interface StudyFilters {
  /** A participant code, or part of one. */
  participant: string
  /** Days as `YYYY-MM-DD` in this browser's time zone; both included. */
  from: string
  to: string
  level: '' | '1' | '2' | '3'
  /** A study group's id: what was recorded while its author was in it. */
  group: string
}

export const FILTERS = ['participant', 'from', 'to', 'level', 'group'] as const

const GROUP = /^[0-9a-f-]{36}$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

export function readFilters(params: URLSearchParams): StudyFilters {
  const day = (name: string) => {
    const value = params.get(name) ?? ''
    return DAY.test(value) && !Number.isNaN(startOf(value).getTime()) ? value : ''
  }
  const level = params.get('level') ?? ''
  return {
    participant: cleanCode(params.get('participant') ?? ''),
    from: day('from'),
    to: day('to'),
    level: /^[123]$/.test(level) ? (level as StudyFilters['level']) : '',
    group: GROUP.test(params.get('group') ?? '') ? params.get('group')! : '',
  }
}

/** What a code can hold, as the server accepts it. */
export function cleanCode(text: string): string {
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 10)
}

/** The shared filters of an address, without the tab's own parameters. */
export function sharedFilters(params: URLSearchParams): URLSearchParams {
  const shared = new URLSearchParams()
  for (const name of FILTERS) {
    const value = params.get(name)
    if (value) shared.set(name, value)
  }
  return shared
}

/** The address's parameters with some changed; an empty value takes one out. */
export function withParams(
  { filters }: StaffAddress,
  changes: Record<string, string>,
): URLSearchParams {
  const next = new URLSearchParams(filters)
  for (const [name, value] of Object.entries(changes)) {
    if (value) next.set(name, value)
    else next.delete(name)
  }
  return next
}

/** The first instant of a day in this browser's time zone. */
export const startOf = (day: string) => {
  const [year, month, date] = day.split('-').map(Number)
  return new Date(year, month - 1, date)
}

/** The filters as the server takes them: a period of instants, its end not included. */
export function filterQuery(filters: StudyFilters): URLSearchParams {
  const query = new URLSearchParams()
  if (filters.participant) query.set('participant', filters.participant)
  if (filters.from) query.set('since', startOf(filters.from).toISOString())
  if (filters.to) {
    const end = startOf(filters.to)
    end.setDate(end.getDate() + 1)
    query.set('until', end.toISOString())
  }
  if (filters.level) query.set('level', filters.level)
  if (filters.group) query.set('group', filters.group)
  return query
}
