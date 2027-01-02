import type { Auth } from '../../auth/useAuth'
import { request } from '../../documents/api'
import type { Providers } from '../../dictation/useProviders'
import { timeZone, today } from '../../../app/timeZone'
import { exampleCosts } from './example'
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

interface Answer {
  rows: Use[]
  month: Total
  prices_invalid: boolean
}

export interface Costs extends Answer {
  /** What the server has, used or not (backend/app/api/providers.py). */
  services: Record<Use['service'], Providers>
}

function ask(token: Auth['accessToken'], period: Period) {
  const query = filterQuery({ participant: '', level: '', group: '', ...period })
  query.set('zone', timeZone())
  return request<Answer>(token, 'GET', `/staff/costs?${query}`)
}

/** Before the services were first measured. */
const START = '2026-12-01'

/** All the use there was, up to today. */
export async function readHistory(token: Auth['accessToken'], examples: boolean): Promise<Use[]> {
  const all = { from: START, to: today() }
  return (examples ? exampleCosts(all, today()) : await ask(token, all)).rows
}

/** With `examples`, the invented ones, and the server is not asked. */
export async function readCosts(
  token: Auth['accessToken'],
  examples: boolean,
  period: Period,
): Promise<Costs> {
  if (examples) return exampleCosts(period, today())
  const [answer, asr, llm] = await Promise.all([
    ask(token, period),
    request<Providers>(token, 'GET', '/asr/providers'),
    request<Providers>(token, 'GET', '/llm/providers'),
  ])
  return { ...answer, services: { asr, llm } }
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

/** Rows added up. */
export interface Sum extends Use {
  /** The uses that came with a recording; the others were for another level. */
  recorded: number
}

/** The rows added up by what `key` says, in the order they first come. */
export function addUp(rows: Use[], key: (row: Use) => string): Sum[] {
  const sums = new Map<string, Sum>()
  for (const row of rows) {
    const name = key(row)
    const recorded = row.origin === 'dictation' ? row.uses : 0
    const sum = sums.get(name)
    if (!sum) {
      sums.set(name, { ...row, recorded })
      continue
    }
    for (const count of COUNTS) sum[count] += row[count]
    sum.recorded += recorded
  }
  return [...sums.values()]
}
