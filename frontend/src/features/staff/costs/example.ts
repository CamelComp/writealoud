import type { Providers } from '../../dictation/useProviders'
import { addDays } from '../../../app/timeZone'
import { addUp, type Costs, type Use } from './api'
import { daysIn, periods, type Period } from './period'

// The invented use a developer sees in place of the real one, to look at only. It is made here, in
// the browser: the server is not asked. A day has the same numbers however often it is looked at,
// and the days end today. The prices are the published ones of 2026-12-31, for the costs to look real;
// the real use has the ones set on the server.

/** How far back it goes: more than a last month needs. */
const DAYS = 90

const SERVICES: Costs['services'] = {
  asr: {
    default: 'elevenlabs',
    providers: [
      provider('elevenlabs', 'ElevenLabs Scribe v3 Live', 'scribe_v3_live'),
      provider('assemblyai', 'AssemblyAI Universal-3.6 Pro', 'universal-3-6-pro'),
    ],
  },
  llm: {
    default: 'openai',
    providers: [
      provider('openai', 'OpenAI GPT-6 Luna', 'gpt-6-luna'),
      provider('anthropic', 'Claude Haiku 5.5', 'claude-haiku-5-5'),
    ],
  },
}

function provider(id: string, label: string, model: string): Providers['providers'][number] {
  return { id, label, model, enabled: true, reason: null }
}

/** Numbers from 0 to 1 that depend on the text alone (FNV-1a, then mulberry32). */
function numbersOf(text: string): () => number {
  let state = 0x811c9dc5
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 0x01000193)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let n = Math.imul(state ^ (state >>> 15), state | 1)
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
    return ((n ^ (n >>> 14)) >>> 0) / 2 ** 32
  }
}

function useOn(day: string): Use[] {
  const next = numbersOf(day)
  const between = (low: number, high: number) => low + Math.floor(next() * (high - low + 1))
  /** How many of `n` something happens to. */
  const some = (n: number, chance: number) => {
    let count = 0
    for (let i = 0; i < n; i++) if (next() < chance) count++
    return count
  }
  const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())

  const speech = (provider: string, model: string, uses: number, hour: number): Use => {
    const cancelled = some(uses, 0.08)
    const audio_ms = uses * between(70_000, 190_000)
    return {
      ...{ day, service: 'asr', provider, model: `${provider}/${model}`, origin: 'dictation' },
      ...{ uses, guests: some(uses, 0.3), cancelled, failed: some(uses - cancelled, 0.04) },
      ...{ audio_ms, input_tokens: 0, output_tokens: 0 },
      ...{ cost_usd: (audio_ms / 3_600_000) * hour },
      ...{ unpriced: 0, unmeasured: 0 },
    }
  }
  const edits = (
    of: { provider: string; model: string; input: number; output: number },
    origin: Use['origin'],
    uses: number,
  ): Use => {
    // While recording, an edit is often dropped for a newer one.
    const cancelled = some(uses, origin === 'dictation' ? 0.12 : 0.03)
    const failed = some(uses - cancelled, 0.02)
    const done = uses - cancelled - failed
    const input_tokens = done * between(1100, 1900)
    const output_tokens = done * between(120, 320)
    return {
      ...{ day, service: 'llm', provider: of.provider, model: of.model, origin },
      ...{ uses, guests: some(uses, 0.3), cancelled, failed, audio_ms: 0 },
      ...{ input_tokens, output_tokens },
      cost_usd: (input_tokens * of.input + output_tokens * of.output) / 1_000_000,
      // As on the server: the tokens of an edit that did not end are not known.
      ...{ unpriced: 0, unmeasured: cancelled + failed },
    }
  }

  const main = weekend ? between(2, 6) : between(12, 30)
  const other = weekend ? between(1, 2) : between(2, 7)
  const openai = { provider: 'openai', model: 'gpt-6-luna', input: 0.1, output: 0.5 }
  const anthropic = { provider: 'anthropic', model: 'claude-haiku-5-5', input: 0.1, output: 0.5 }
  return [
    speech('elevenlabs', 'scribe_v3_live', main, 0.22),
    speech('assemblyai', 'universal-3-6-pro', other, 0.45),
    edits(openai, 'dictation', main * between(4, 7)),
    edits(openai, 'level', between(1, main)),
    edits(anthropic, 'dictation', other * between(4, 7)),
    edits(anthropic, 'level', between(1, other)),
  ]
}

export function exampleCosts(period: Period, today: string): Costs {
  const first = addDays(today, 1 - DAYS)
  const rowsOf = ({ from, to }: Period) =>
    daysIn({ from: from < first ? first : from, to: to > today ? today : to }).flatMap((day) =>
      useOn(day),
    )
  // Never empty: the month so far has today.
  const [{ uses, cost_usd, unpriced, unmeasured }] = addUp(rowsOf(periods(today).month), () => '')
  return {
    rows: rowsOf(period),
    month: { uses, cost_usd, unpriced, unmeasured },
    prices_invalid: false,
    services: SERVICES,
  }
}
