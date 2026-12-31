import type { Auth } from '../../auth/useAuth'
import type { Level } from '../../dictation/protocol'
import { request } from '../../documents/api'
import { askFor } from '../examples'
import { timeZone } from '../../../app/timeZone'
import { filterQuery, type StudyFilters } from '../study/filters'

// The study at a glance. Types mirror backend/app/api/staff/overview.py.

type Token = Auth['accessToken']

export const OUTCOMES = ['stopped', 'limit', 'cancelled', 'failed', 'disconnected'] as const
export type Outcome = (typeof OUTCOMES)[number]

/** The middle of a sample; null when there are too few to say. */
export interface Spread {
  level: Level
  sample: number
  median: number | null
  low: number | null
  high: number | null
}

export interface Day {
  /** `YYYY-MM-DD`: the day, or the Monday of the week. */
  start: string
  recordings: number
  participants: number
  speech_ms: number
}

export interface Totals {
  participants: number
  documents: number
  recordings: number
  speech_ms: number
  untimed: number
}

export interface GroupNumbers {
  /** Null: recorded while in no group. */
  id: string | null
  name: string | null
  totals: Totals
  /** Median of the participants. */
  recordings_each: number | null
  kept: Spread[]
  /** Median of the recordings. */
  editing_ms: number | null
}

export interface Overview {
  totals: Totals
  /** Side by side; empty when nobody is in one, or when the filters choose one. */
  groups: GroupNumbers[]
  days: Day[]
  by_week: boolean
  levels: { level: Level; recorded: number; versions: number; participants: number }[]
  /** Share of words kept: participants' median and quartiles. */
  kept: Spread[]
  /** `high` is the 95th percentile. */
  editing_ms: Spread[]
  outcomes: Partial<Record<Outcome, number>>
  /** Texts still to be counted, missing from `kept`. */
  uncounted: number
}

export const readOverview = (token: Token, examples: boolean, filters: StudyFilters) => {
  const query = askFor(examples, filterQuery(filters))
  query.set('zone', timeZone())
  return request<Overview>(token, 'GET', `/staff/overview?${query}`)
}

export interface Dictation {
  ended_at: string
  participant_code: string
  document_id: string | null
  level: Level
  outcome: Outcome
  speech_ms: number
}

export const listDictations = (
  token: Token,
  examples: boolean,
  filters: StudyFilters,
  outcome: Outcome | null,
  page: number,
) => {
  const query = askFor(examples, filterQuery(filters))
  if (outcome) query.set('outcome', outcome)
  query.set('page', String(page))
  return request<{ total: number; page_size: number; dictations: Dictation[] }>(
    token,
    'GET',
    `/staff/dictations?${query}`,
  )
}
