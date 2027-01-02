import { expect, test, type Page } from '@playwright/test'
import { CORS, enterAs, serve } from './supabase.js'

// The Costs tab with invented numbers. How they are counted is tested on the server
// (backend/tests/test_usage_db.py).

const NONE = { unpriced: 0, unmeasured: 0, guests: 0, cancelled: 0, failed: 0 }
const EDIT = {
  ...{
    day: '2026-11-02',
    service: 'llm',
    provider: 'openai',
    model: 'gpt-6-luna',
    origin: 'level',
  },
  ...{ ...NONE, uses: 3, cost_usd: 0.75, unmeasured: 1, cancelled: 1, guests: 2 },
  ...{ audio_ms: 0, input_tokens: 2000, output_tokens: 500 },
}
const SPEECH = {
  ...{ day: '2026-11-02', service: 'asr', provider: 'elevenlabs' },
  ...{ ...NONE, model: 'elevenlabs/scribe_v3_live', origin: 'dictation', uses: 1 },
  ...{ cost_usd: 0.125, audio_ms: 90_000, input_tokens: 0, output_tokens: 0 },
}
const ROWS = [
  EDIT,
  SPEECH,
  { ...SPEECH, model: 'elevenlabs/scribe_v2_realtime', cost_usd: 0, unpriced: 1 },
  { ...EDIT, day: '2026-11-04', origin: 'dictation', cost_usd: 1, unmeasured: 0 },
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

const service = (id: string, label: string, model: string, enabled = true) => ({
  ...{ id, label, model, enabled },
  reason: enabled ? null : 'Not enabled',
})
const FAKE = service('fake', 'Fake', 'fake')
const PROVIDERS = {
  asr: [
    service('elevenlabs', 'ElevenLabs Scribe v3 Live', 'scribe_v3_live'),
    service('assemblyai', 'AssemblyAI Universal-3.6 Pro', 'universal-3-6-pro', false),
    FAKE,
  ],
  llm: [
    service('openai', 'OpenAI GPT-6 Luna', 'gpt-6-luna'),
    service('anthropic', 'Claude Haiku 5.5', 'claude-haiku-5-5', false),
    FAKE,
  ],
}

/** The services of the live site; the test server only has the fakes on. */
async function serveProviders(page: Page) {
  for (const kind of ['asr', 'llm'] as const)
    await page.route(new RegExp(`127\\.0\\.0\\.1:\\d+/${kind}/providers$`), (route) =>
      route.request().method() === 'OPTIONS'
        ? route.fulfill({ status: 204, headers: CORS })
        : route.fulfill({
            headers: CORS,
            json: { default: PROVIDERS[kind][0].id, providers: PROVIDERS[kind] },
          }),
    )
}

const table = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true }).getByRole('table')
const row = (page: Page, of: string, name: string) =>
  table(page, of).getByRole('row').filter({ hasText: name })
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test('an administrator sees what was spent and with what', async ({ page }) => {
  const asked = await serve(page, {
    'GET /staff/costs': { rows: ROWS, month: MONTH, prices_invalid: false },
  })
  await serveProviders(page)
  await enterAs(page, 'admin')
  await page.goto('/#/staff/costs?from=2026-11-02&to=2026-11-05')
  await expect(page.getByRole('definition').first()).toContainText('$1.88') // 1.875
  await expect(page.getByText('without a known cost')).toHaveCount(0)
  await page.getByRole('definition').first().getByRole('button').hover()
  await expect(page.getByRole('tooltip')).toContainText('3 without a known cost')
  await expect(page.getByText('$12.50')).toBeVisible()
  // As the price table on the server names them.
  await expect(
    page.getByText('No price for: elevenlabs/scribe_v2_realtime, free-llm.'),
  ).toBeVisible()
  await expect(page.getByRole('img')).toHaveCount(1)

  const speech = 'Speech recognition'
  await expect(row(page, speech, 'Scribe v3 Live')).toContainText('Default')
  const cell = (of: string, name: string, n: number) => row(page, of, name).getByRole('cell').nth(n)
  await expect(cell(speech, 'Scribe v3 Live', 6)).toHaveText('US$5.00')
  await expect(cell(speech, 'Scribe v3 Live', 7)).toHaveText('0.0 h of 2.5 h')
  const older = row(page, speech, 'ElevenLabs Scribe v2 Realtime')
  await expect(older).toContainText('Cost not known')
  await expect(older).not.toContainText('Default')
  await expect(older.getByRole('cell').nth(6)).toHaveText('–')
  await expect(row(page, speech, 'AssemblyAI')).toContainText('Disabled')
  await expect(row(page, speech, 'AssemblyAI')).toContainText('$0.00')
  await expect(row(page, speech, 'Fake')).toHaveCount(0)
  await expect(row(page, speech, 'Total').getByRole('cell').nth(1)).toHaveText('2')
  expect(await fits(page)).toBe(true)

  await page.getByRole('link', { name: 'Text editing' }).click()
  const editing = 'Text editing'
  const luna = row(page, editing, 'OpenAI GPT-6 Luna')
  await expect(luna).toContainText('Default')
  await expect(luna).toContainText('$1.75')
  await expect(luna).toContainText('4,000')
  // All, from a recording, for another level.
  for (const [n, count] of ['6', '3', '3'].entries())
    await expect(luna.getByRole('cell').nth(n + 1)).toHaveText(count)
  await expect(row(page, editing, 'free-llm')).toContainText('Cost not known')
  await expect(row(page, editing, 'Anthropic Claude Haiku 5.5')).toContainText('Disabled')
  await expect(row(page, editing, 'Total')).toContainText('$1.75')
  for (const [n, count] of ['7', '3', '4'].entries())
    await expect(
      row(page, editing, 'Total')
        .getByRole('cell')
        .nth(n + 1),
    ).toHaveText(count)
  // Dearest first.
  await expect(table(page, editing).getByRole('row').nth(1)).toContainText('GPT-6 Luna')
  await cell(editing, 'GPT-6 Luna', 8).getByRole('button').focus()
  await expect(page.getByRole('tooltip')).toContainText('1 without a known cost')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  expect(await fits(page)).toBe(true)

  // Day by day keeps the period and the kind of service.
  await page.getByRole('link', { name: 'Day by day' }).click()
  await expect(table(page, 'Day by day').getByRole('row')).toHaveCount(4)
  await expect(table(page, 'Day by day').getByRole('row').nth(1)).toContainText('Nov 4')
  await expect(table(page, 'Day by day')).not.toContainText('Scribe')
  expect(await fits(page)).toBe(true)
  await page.getByRole('link', { name: 'Summary', exact: true }).click()
  await expect(luna).toContainText('$1.75')

  // The kind of service is in the address: another period, a reload and Back keep it.
  await page.getByRole('link', { name: 'This week' }).click()
  await expect(page.getByRole('link', { name: 'This week' })).toHaveAttribute('aria-current')
  await expect(table(page, editing)).toBeVisible()
  await expect.poll(() => asked.at(-1)?.query).not.toContain('since=2026-11-02')
  expect(asked.at(-1)?.query).toContain('zone=')
  await page.reload()
  await expect(table(page, editing)).toBeVisible()
  await page.getByRole('link', { name: speech }).click()
  await expect(table(page, speech)).toBeVisible()
  await expect(page.getByRole('link', { name: 'This week' })).toHaveAttribute('aria-current')
  await page.goBack()
  await expect(table(page, editing)).toBeVisible()
})

test('a developer sees invented use of four services, and none of it is asked for', async ({
  page,
}) => {
  const asked = await serve(page, {
    'GET /staff/costs': { rows: [], month: { ...MONTH, uses: 0 }, prices_invalid: false },
  })
  await serveProviders(page)
  await enterAs(page, 'developer')
  await page.goto('/#/staff/services/costs')
  await page.getByRole('link', { name: 'Last month' }).click()
  await expect(page.getByText('No price for')).toHaveCount(0)
  await expect(row(page, 'Speech recognition', 'AssemblyAI')).toContainText('of US$50')
  await expect(row(page, 'Speech recognition', 'ElevenLabs')).toContainText('Default')
  await page.getByRole('link', { name: 'Text editing' }).click()
  await expect(row(page, 'Text editing', 'Claude Haiku 5.5')).toContainText('None')
  await page.getByRole('link', { name: 'Day by day' }).click()
  await expect(table(page, 'Day by day').getByRole('row')).toHaveCount(21)
  await page.getByRole('link', { name: 'Next' }).click()
  await expect(page.getByText(/^21 to/)).toBeVisible()
  await page.getByRole('link', { name: 'Speech recognition' }).click()
  await expect(page.getByText(/^1 to 20 of/)).toBeVisible()
  await page.getByRole('link', { name: 'Summary', exact: true }).click()
  expect(asked.filter(({ route }) => route.includes('costs'))).toEqual([])

  await page.getByRole('button', { name: 'Show the real study' }).click()
  await expect(page.getByText('The services were not used in this period.')).toBeVisible()
  await expect(row(page, 'Speech recognition', 'ElevenLabs')).toContainText('$0.00')
  await expect(row(page, 'Speech recognition', 'AssemblyAI')).toContainText('Disabled')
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
