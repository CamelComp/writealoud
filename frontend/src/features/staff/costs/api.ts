import type { Auth } from '../../auth/useAuth'
import { request } from '../../documents/api'
import { askFor } from '../examples'
import { timeZone } from '../../../app/timeZone'
import type { Period } from './period'
import { filterQuery } from '../study/filters'

// What the services were used for. Types mirror backend/app/api/staff/costs.py.

export interface Total {
  uses: number
  /** Estimated, of the uses that have a cost. */
  cost_usd: number
  /** Without a cost: their model had no price. */
  unpriced: number
  /** Without a cost: the service did not say what it counted. */
  unmeasured: number
}

export interface Use extends Total {
  /** `YYYY-MM-DD` in this browser's time zone. */
  day: string
  service: 'asr' | 'llm'
  provider: string
  model: string
  origin: 'dictation' | 'level'
  guests: number
  cancelled: number
  failed: number
  audio_ms: number
  input_tokens: number
  output_tokens: number
}

export interface Costs {
  rows: Use[]
  month: Total
  prices_invalid: boolean
}

export const readCosts = (token: Auth['accessToken'], examples: boolean, period: Period) => {
  const query = askFor(examples, filterQuery({ participant: '', level: '', group: '', ...period }))
  query.set('zone', timeZone())
  return request<Costs>(token, 'GET', `/staff/costs?${query}`)
}

const COUNTS = [
  'uses',
  'cost_usd',
  'unpriced',
  'unmeasured',
  'guests',
  'cancelled',
  'failed',
  'audio_ms',
  'input_tokens',
  'output_tokens',
] as const

/** The rows added up by what `key` says, in the order they first come. */
export function addUp(rows: Use[], key: (row: Use) => string): Use[] {
  const sums = new Map<string, Use>()
  for (const row of rows) {
    const name = key(row)
    const sum = sums.get(name)
    if (!sum) sums.set(name, { ...row })
    else for (const count of COUNTS) sum[count] += row[count]
  }
  return [...sums.values()]
}
