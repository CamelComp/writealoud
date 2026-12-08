import type { Level } from '../dictation/protocol'

// The three intervention levels (task 25.5, draft pending validation with the team).
export const LEVELS: { value: Level; name: string; hint: string; detail: string }[] = [
  {
    value: 1,
    name: 'Minimal',
    hint: 'Fixes grammar and slips. Keeps your sentences.',
    detail:
      'Removes "uh", repeated words and self-corrections, fixes grammar and punctuation. Your sentences and their order stay the same.',
  },
  {
    value: 2,
    name: 'Medium',
    hint: 'Also makes sentences read naturally.',
    detail:
      'Everything in Minimal, plus splitting, joining or rewording sentences so they read naturally. The order of your ideas stays the same.',
  },
  {
    value: 3,
    name: 'Maximum',
    hint: 'May reorganize and rewrite the text.',
    detail:
      'Edits like a good editor: may reorder and rewrite freely, without adding or removing information.',
  },
]

export function levelName(level: Level): string {
  return LEVELS.find((l) => l.value === level)?.name ?? String(level)
}
