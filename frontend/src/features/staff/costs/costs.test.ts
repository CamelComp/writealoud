import { expect, it } from 'vitest'
import { addUp, type Use } from './api'
import { daysIn, periods, readPeriod } from './period'

it('knows the week, this month and the last', () => {
  // A Sunday, the last day of its week.
  expect(periods(new Date(2026, 2, 1))).toEqual({
    week: { from: '2026-02-23', to: '2026-03-01' },
    month: { from: '2026-03-01', to: '2026-03-01' },
    lastMonth: { from: '2026-02-01', to: '2026-02-28' },
  })
  expect(daysIn({ from: '2026-02-27', to: '2026-03-01' })).toEqual([
    '2026-02-27',
    '2026-02-28',
    '2026-03-01',
  ])
})

it('falls back to this month for an address it cannot read', () => {
  const today = new Date(2026, 2, 5)
  const read = (query: string) => readPeriod(new URLSearchParams(query), today)
  expect(read('from=2026-01-02&to=2026-01-03')).toEqual({ from: '2026-01-02', to: '2026-01-03' })
  for (const query of ['', 'from=2026-01-02', 'from=2026-01-03&to=2026-01-02', 'from=x&to=y'])
    expect(read(query)).toEqual({ from: '2026-03-01', to: '2026-03-05' })
})

it('adds up rows without changing them', () => {
  const row = {
    ...{ day: '2026-01-02', service: 'llm', provider: 'p', model: 'a', origin: 'level' },
    ...{ uses: 2, cost_usd: 0.25, unpriced: 0, unmeasured: 1, guests: 1, cancelled: 1, failed: 0 },
    ...{ audio_ms: 0, input_tokens: 10, output_tokens: 3 },
  } as Use
  const rows = [row, { ...row, day: '2026-01-03', cost_usd: 0.5 }, { ...row, model: 'b' }]
  const [a, b] = addUp(rows, ({ model }) => model)
  expect([a.uses, a.cost_usd, a.input_tokens, a.unmeasured]).toEqual([4, 0.75, 20, 2])
  expect([b.uses, b.cost_usd]).toEqual([2, 0.25])
  expect(row.uses).toBe(2)
})
