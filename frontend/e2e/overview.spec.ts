import { expect, test, type Page } from '@playwright/test'
import { enterAs, serve } from './supabase.js'

// The study's overview with invented numbers. How they are counted is tested on the server
// (backend/tests/test_overview_db.py).

const FEW = { median: null, low: null, high: null }
const OVERVIEW = {
  totals: { participants: 3, documents: 4, recordings: 7, speech_ms: 150_000, untimed: 1 },
  days: [
    { start: '2026-11-02', recordings: 5, participants: 2, speech_ms: 90_000 },
    { start: '2026-11-03', recordings: 0, participants: 0, speech_ms: 0 },
    { start: '2026-11-04', recordings: 2, participants: 1, speech_ms: 60_000 },
  ],
  by_week: false,
  levels: [
    { level: 1, recorded: 6, versions: 7, participants: 3 },
    { level: 2, recorded: 1, versions: 2, participants: 1 },
    { level: 3, recorded: 0, versions: 0, participants: 0 },
  ],
  kept: [
    { level: 1, sample: 3, median: 0.9, low: 0.85, high: 0.95 },
    { level: 2, sample: 1, ...FEW },
    { level: 3, sample: 0, ...FEW },
  ],
  editing_ms: [
    { level: 1, sample: 6, median: 1200, low: null, high: null },
    { level: 2, sample: 1, ...FEW },
    { level: 3, sample: 0, ...FEW },
  ],
  groups: [],
  outcomes: { stopped: 6, failed: 2 },
  uncounted: 0,
}
const FAILED = {
  ended_at: '2026-11-04T15:00:00Z',
  participant_code: 'P-7K3QX9MD',
  document_id: null,
  level: 1,
  outcome: 'failed',
  speech_ms: 6_000,
}

async function open(page: Page, overview: object = OVERVIEW) {
  const asked = await serve(page, {
    'GET /staff/overview': overview,
    'GET /staff/dictations': { total: 1, page_size: 50, dictations: [FAILED] },
    'GET /staff/documents': { total: 0, page_size: 50, documents: [] },
    'GET /staff/participants': { total: 0, page_size: 50, participants: [] },
  })
  await enterAs(page, 'researcher')
  return asked
}

test('the overview is the first tab, says its samples and leads to the lists', async ({ page }) => {
  const asked = await open(page)
  await expect(page.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
  expect(asked.at(-1)?.query).toContain('zone=')

  const kept = page.getByRole('region', { name: 'Words kept by the AI' })
  await expect(kept.getByRole('row', { name: /Minimal/ }).first()).toContainText('3')
  await expect(kept.getByRole('row', { name: /Minimal/ }).first()).toContainText('90%')
  await expect(kept.getByRole('row', { name: /Medium/ }).first()).toContainText('Not enough data')
  await expect(page.getByRole('img')).toHaveCount(5)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )

  // The chart's numbers as a table; a day leads to its documents.
  const use = page.getByRole('region', { name: 'Use per day' }).first()
  await use.getByText('Show as a table').click()
  await use.getByRole('link', { name: /Nov.*4/ }).click()
  await expect(page.getByLabel('From')).toHaveValue('2026-11-04')
  await expect(page.getByLabel('To', { exact: true })).toHaveValue('2026-11-04')
  // Tabs keep the filters.
  await page.getByRole('link', { name: 'Overview' }).click()
  await expect.poll(() => asked.at(-1)?.query).toContain('since=')
  await page.getByRole('button', { name: 'Clear filters' }).click()

  await page.getByRole('link', { name: 'Participants who recorded' }).click()
  await expect(page.getByLabel('Only people with recordings')).toBeChecked()
  await page.goBack()

  await page.getByRole('link', { name: 'Failed' }).click()
  await expect(page.getByRole('row', { name: /P-7K3QX9MD/ })).toContainText('Not saved')
  expect(asked.at(-1)?.query).toBe('?outcome=failed&page=1')
  // Filtering this list stays on it.
  await page.getByLabel('Has a version at').selectOption('1')
  await expect.poll(() => asked.at(-1)?.query).toBe('?level=1&outcome=failed&page=1')
})

test('a day alone is not a chart, and an empty study says so', async ({ page }) => {
  await open(page, { ...OVERVIEW, days: OVERVIEW.days.slice(0, 1) })
  await expect(page.getByText(/^Not enough data for a chart/)).toBeVisible()
  await expect(page.getByRole('img', { name: /^Use per day/ })).toHaveCount(0)
})

test('nothing recorded yet', async ({ page }) => {
  await open(page, {
    ...OVERVIEW,
    totals: { participants: 0, documents: 0, recordings: 0, speech_ms: 0, untimed: 0 },
    days: [],
    outcomes: {},
  })
  await expect(page.getByText('Nothing was recorded with these filters.')).toBeVisible()
  await expect(page.getByRole('img')).toHaveCount(0)
})
