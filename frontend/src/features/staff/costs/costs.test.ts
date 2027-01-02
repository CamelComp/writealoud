import { expect, it } from 'vitest'
import { addDays } from '../../../app/timeZone'
import { coveredThisMonth, freeUse } from './allowance'
import { addUp, type Costs, type Use } from './api'
import { exampleCosts } from './example'
import { daysIn, periods, readPeriod } from './period'
import { byDay, byService, costPerHour, totalOf } from './services'

it('knows the week, this month and the last', () => {
  // A Sunday, the last day of its week.
  expect(periods('2026-03-01')).toEqual({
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
  const today = '2026-03-05'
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

const row = (changes: Partial<Use>): Use => ({
  ...{ day: '2026-01-02', service: 'asr', provider: 'elevenlabs', origin: 'dictation' },
  ...{ model: 'elevenlabs/scribe_v3_live', uses: 1, cost_usd: 0.1, unpriced: 0, unmeasured: 0 },
  ...{ guests: 0, cancelled: 0, failed: 0, audio_ms: 360_000, input_tokens: 0, output_tokens: 0 },
  ...changes,
})
const provider = (id: string, label: string, model: string, enabled = true) => ({
  ...{ id, label, model, enabled, reason: null },
})
const costs = (...rows: Use[]): Costs => ({
  rows,
  month: { uses: 0, cost_usd: 0, unpriced: 0, unmeasured: 0 },
  prices_invalid: false,
  services: {
    asr: {
      default: 'elevenlabs',
      providers: [
        provider('elevenlabs', 'ElevenLabs Scribe v3 Live', 'scribe_v3_live'),
        provider('assemblyai', 'AssemblyAI Universal-3.6 Pro', 'universal-3-6-pro', false),
        provider('fake', 'Fake (scripted)', 'fake'),
      ],
    },
    llm: {
      default: 'openai',
      providers: [
        provider('openai', 'OpenAI GPT-6 Luna', 'gpt-6-luna'),
        provider('anthropic', 'Claude Haiku 5.5', 'claude-haiku-5-5', false),
        provider('fake', 'Fake (mechanical)', 'fake'),
      ],
    },
  },
})

it('lists every provider, used or not, and the fake only when used', () => {
  const names = (rows: Use[], kind: 'asr' | 'llm') =>
    byService(costs(...rows), kind).map(({ name }) => name)
  expect(names([], 'asr')).toEqual(['ElevenLabs Scribe v3 Live', 'AssemblyAI Universal-3.6 Pro'])
  expect(names([], 'llm')).toEqual(['OpenAI GPT-6 Luna', 'Anthropic Claude Haiku 5.5'])
  const fake = row({ provider: 'fake', model: 'fake', cost_usd: 0, unpriced: 1 })
  expect(names([fake], 'asr')).toContain('Fake (scripted)')
  expect(names([fake], 'llm')).not.toContain('Fake (mechanical)')
  expect(byService(costs(), 'asr').map(({ disabled }) => disabled)).toEqual([false, true])
})

it('keeps the models of a provider apart, and only the present one is the default', () => {
  const lines = byService(
    costs(
      row({}),
      row({ day: '2026-01-03' }),
      row({ model: 'elevenlabs/scribe_v2_realtime', cost_usd: 9 }),
      row({ model: 'elevenlabs/scribe_v9', cost_usd: 8 }),
    ),
    'asr',
  )
  expect(lines.map(({ name, isDefault, use }) => [name, isDefault, use.uses])).toEqual([
    ['ElevenLabs Scribe v2 Realtime', false, 1],
    ['ElevenLabs scribe_v9', false, 1],
    ['ElevenLabs Scribe v3 Live', true, 2],
    ['AssemblyAI Universal-3.6 Pro', false, 0],
  ])
})

it('joins what an edit was for in one line, and says how many of each', () => {
  const edit = { service: 'llm', provider: 'openai', model: 'gpt-6-luna' } as const
  const found = costs(row({ ...edit, uses: 5 }), row({ ...edit, uses: 2, origin: 'level' }))
  expect(byService(found, 'llm')[0].use).toMatchObject({ uses: 7, recorded: 5 })
  expect(totalOf(found, 'llm')).toMatchObject({ uses: 7, recorded: 5 })
  expect(totalOf(found, 'asr')).toMatchObject({ uses: 0, cost_usd: 0 })
  expect(byDay(found, 'llm').map(({ use }) => use.uses)).toEqual([7])
  expect(byDay(found, 'asr')).toEqual([])
})

it('knows the cost of an hour only when it knows the cost of every use', () => {
  expect(costPerHour(row({}))).toBeCloseTo(1)
  expect(costPerHour(row({ unpriced: 1 }))).toBeNull()
  expect(costPerHour(row({ unmeasured: 1 }))).toBeNull()
  expect(costPerHour(row({ audio_ms: 0 }))).toBeNull()
})

it.each(['2026-03-01', '2026-12-31'])('invents the same use all day, up to %s', (today) => {
  const { month, lastMonth, week } = periods(today)
  const of = (period = month) => exampleCosts(period, today)
  expect(of()).toEqual(of())
  expect(of(week).rows.at(-1)?.day).toBe(today)
  expect(of({ from: today, to: addDays(today, 5) }).rows).toEqual(
    of({ from: today, to: today }).rows,
  )
  expect(of({ from: '2020-01-01', to: '2020-02-01' }).rows).toEqual([])
  // The same day has the same numbers in any period.
  const last = addDays(today, -40)
  const long = of({ from: last, to: today }).rows
  expect(long.filter(({ day }) => day === today)).toEqual(of({ from: today, to: today }).rows)

  // Every state the page has.
  for (const kind of ['asr', 'llm'] as const) {
    const lines = byService(of(lastMonth), kind)
    expect(lines).toHaveLength(2)
    expect(lines.filter(({ isDefault }) => isDefault)).toHaveLength(1)
    for (const { use } of lines)
      expect(Math.min(use.uses, use.guests, use.cancelled)).toBeGreaterThan(0)
    expect(lines.reduce((sum, { use }) => sum + use.failed, 0)).toBeGreaterThan(0)
  }
  expect(byService(of(lastMonth), 'asr').map(({ use }) => costPerHour(use))).toEqual([
    expect.closeTo(0.22),
    expect.closeTo(0.45),
  ])
  const [all] = addUp(of().rows, () => '')
  expect(of(lastMonth).month).toMatchObject({ uses: all.uses, cost_usd: all.cost_usd })
})

it('counts free hours by month and a credit since the start', () => {
  const today = '2026-02-10'
  const hours = (day: string, n: number) => row({ day, audio_ms: n * 3_600_000, cost_usd: n * 0.2 })
  const paid = (day: string, cost_usd: number) => row({ day, provider: 'assemblyai', cost_usd })
  const used = (provider: string, ...rows: Use[]) => freeUse(provider, rows, today)?.used
  expect(used('elevenlabs', hours('2026-01-31', 9), hours('2026-02-01', 2))).toBe(2)
  expect(used('elevenlabs')).toBe(0)
  expect(used('assemblyai', paid('2026-01-31', 45), paid('2026-02-01', 8))).toBe(53)
  expect(used('openai', row({ provider: 'openai' }))).toBeUndefined()

  const covered = (...rows: Use[]) => coveredThisMonth(rows, today)
  expect(covered(hours('2026-01-31', 9), hours('2026-02-01', 2))).toBeCloseTo(0.4)
  expect(covered(hours('2026-02-01', 10))).toBeCloseTo(0.5)
  expect(covered(paid('2026-01-31', 45), paid('2026-02-01', 8))).toBeCloseTo(5)
  expect(covered(paid('2026-01-31', 60), paid('2026-02-01', 8))).toBe(0)
  expect(covered(row({ day: '2026-02-01', provider: 'openai' }))).toBe(0)
})
