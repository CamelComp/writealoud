import { expect, test } from '@playwright/test'
import { enterAs, serve } from './supabase.js'

// The Costs tab with invented numbers. How they are counted is tested on the server
// (backend/tests/test_usage_db.py).

const NONE = { unpriced: 0, unmeasured: 0, guests: 0, cancelled: 0, failed: 0 }
const EDIT = {
  ...{ day: '2026-11-02', service: 'llm', provider: 'openai', model: 'some-llm', origin: 'level' },
  ...{ ...NONE, uses: 3, cost_usd: 0.75, unmeasured: 1, cancelled: 1, guests: 2 },
  ...{ audio_ms: 0, input_tokens: 2000, output_tokens: 500 },
}
const SPEECH = {
  ...{ day: '2026-11-02', service: 'asr', provider: 'some', model: 'some-asr' },
  ...{ ...NONE, origin: 'dictation', uses: 1, cost_usd: 0.125 },
  ...{ audio_ms: 90_000, input_tokens: 0, output_tokens: 0 },
}
const ROWS = [
  EDIT,
  SPEECH,
  { ...EDIT, day: '2026-11-04', cost_usd: 1, unmeasured: 0 },
  {
    ...EDIT,
    day: '2026-11-04',
    model: 'free-llm',
    uses: 1,
    cost_usd: 0,
    unpriced: 1,
    unmeasured: 0,
  },
]
const MONTH = { uses: 9, cost_usd: 12.5, unpriced: 0, unmeasured: 0 }

test('an administrator sees what was spent and with what', async ({ page }) => {
  const asked = await serve(page, {
    'GET /staff/costs': { rows: ROWS, month: MONTH, prices_invalid: false },
  })
  await enterAs(page, 'admin')
  await page.goto('/#/staff/costs?from=2026-11-02&to=2026-11-05')
  await expect(page.getByRole('definition').first()).toContainText('$1.88') // 1.875
  await expect(page.getByRole('definition').first()).toContainText('2 without a known cost')
  await expect(page.getByText('$12.50')).toBeVisible()
  await expect(page.getByText('No price for: free-llm.')).toBeVisible()
  await expect(page.getByRole('img')).toHaveCount(1)

  const table = page.getByRole('region', { name: 'With what' }).getByRole('table')
  const row = (name: string) => table.getByRole('row').filter({ hasText: name })
  await expect(row('some-llm')).toContainText('$1.75')
  await expect(row('some-llm')).toContainText('4,000')
  await expect(row('some-asr')).toContainText('$0.125')
  await expect(row('free-llm')).toContainText('Cost not known')
  await expect(row('Total')).toContainText('$1.88')
  // Dearest first.
  await expect(table.getByRole('row').nth(1)).toContainText('some-llm')

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.getByRole('link', { name: 'This week' }).click()
  await expect(page.getByRole('link', { name: 'This week' })).toHaveAttribute('aria-current')
  await expect.poll(() => asked.at(-1)?.query).not.toContain('since=2026-11-02')
  expect(asked.at(-1)?.query).toContain('zone=')
})

test('a price table that cannot be read is said', async ({ page }) => {
  await serve(page, {
    'GET /staff/costs': { rows: [], month: { ...MONTH, uses: 0 }, prices_invalid: true },
  })
  await enterAs(page, 'admin')
  await page.goto('/#/staff/costs')
  await expect(page.getByRole('alert')).toContainText('USAGE_PRICES')
  await expect(page.getByText('The services were not used in this period.')).toBeVisible()
})

test('a researcher has no Costs', async ({ page }) => {
  const asked = await serve(page, {})
  await enterAs(page, 'researcher')
  await page.goto('/#/staff/costs')
  await expect(page.getByRole('link', { name: 'Overview' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Costs' })).toHaveCount(0)
  expect(asked.some(({ route }) => route.includes('costs'))).toBe(false)
})
