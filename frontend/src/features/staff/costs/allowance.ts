import type { Total, Use } from './api'
import { addUp } from './api'

// What each service gives for free, from its own pages, read on 2026-12-31:
//   elevenlabs.io/pricing/api: the free plan has 2.5 hours of realtime recognition. The page does
//     not say how often it starts again; it is counted here by month, as the paid plans are.
//   assemblyai.com/pricing: $50 in credits on signing up.
//   developers.openai.com/api/docs/models/gpt-6-luna: not in the free tier. Free daily tokens exist
//     only for organizations that share their data, here the participants' texts, with OpenAI.
//   platform.claude.com/docs/en/about-claude/pricing: no free tier and no free credits.
// Whether an account still has it only its owner knows, so costs are never lowered by it.

export type Allowance = { hours: number } | { credit: number }

const ALLOWANCES: Record<string, Allowance | null> = {
  elevenlabs: { hours: 2.5 },
  assemblyai: { credit: 50 },
  openai: null,
  anthropic: null,
}

/** Null: it gives nothing. Undefined: not known. */
export const allowanceOf = (provider: string) => ALLOWANCES[provider]

const HOUR = 3_600_000

export interface FreeUse {
  allowance: Allowance
  /** Hours this month, or dollars so far, as the allowance counts. It may be past the limit. */
  used: number
}

/** How much of its allowance a provider has used, all its models together. */
export function freeUse(provider: string, history: Use[], today: string): FreeUse | null {
  const allowance = allowanceOf(provider)
  if (!allowance) return null
  const rows = history.filter((row) => row.provider === provider)
  const [all] = addUp('hours' in allowance ? rows.filter(inMonth(today)) : rows, () => '')
  if (!all) return { allowance, used: 0 }
  return { allowance, used: 'hours' in allowance ? all.audio_ms / HOUR : all.cost_usd }
}

/** How much of this month's cost the allowances would cover, if the accounts have them. */
export function coveredThisMonth(history: Use[], today: string): number {
  let covered = 0
  for (const provider of new Set(history.map((row) => row.provider))) {
    const free = freeUse(provider, history, today)
    if (!free?.used) continue
    const ofMonth = history.filter((row) => row.provider === provider && inMonth(today)(row))
    const cost = ofMonth.reduce((sum: number, row: Total) => sum + row.cost_usd, 0)
    if ('hours' in free.allowance) covered += cost * Math.min(1, free.allowance.hours / free.used)
    // The months before had the credit first.
    else covered += Math.max(0, Math.min(cost, free.allowance.credit - (free.used - cost)))
  }
  return covered
}

const inMonth = (today: string) => (row: Use) => row.day.slice(0, 7) === today.slice(0, 7)
