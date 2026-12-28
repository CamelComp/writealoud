import { expect, test, type Page } from '@playwright/test'
import { enterAs, openProfile, serve, viewAs } from './supabase.js'

// The invented study, for a developer. That it stays apart from the real one is tested on the server
// (backend/tests/test_seed_demo_db.py).

const ID = '0b5a1c1e-6c0f-4e43-9a55-0a6f0f0c7a10'
const group = (name: string) => ({
  id: ID,
  name,
  description: '',
  join_code: 'K7M2QX',
  open: true,
  members: 1,
  created_at: '2026-11-02T10:00:00Z',
})
const STAY = {
  participant_code: 'P-7K3QX9MD',
  joined_at: '2026-11-03T10:00:00Z',
  left_at: null,
  by_team: false,
}
const DELETED = {
  id: ID,
  participant_code: 'P-7K3QX9MD',
  title: 'Garden',
  created_at: '2026-11-02T10:00:00Z',
  deleted_at: '2026-11-03T10:00:00Z',
  erased_at: '2026-12-03T10:00:00Z',
  recordings: 1,
  speech_ms: 60_000,
}
const invented = (url: URL) => url.searchParams.get('examples') === 'true'
const ofGroup = (url: URL) => group(invented(url) ? 'Invented class' : 'Real class')

const answer = (page: Page) =>
  serve(page, {
    'GET /staff/groups': (_: unknown, url: URL) => ({ groups: [ofGroup(url)] }),
    [`GET /staff/groups/${ID}`]: (_: unknown, url: URL) => ({ ...ofGroup(url), stays: [STAY] }),
    'GET /staff/trash': { total: 1, page_size: 50, documents: [DELETED] },
  })
const note = (page: Page, name: string) => page.getByRole('region', { name, exact: true })
const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Research area' }).getByRole('link', { name, exact: true })

test('a developer starts from the examples, only to read, and goes to the real study', async ({
  page,
}) => {
  const asked = await answer(page)
  await enterAs(page, 'developer')
  await expect(note(page, 'Example data')).toBeVisible()

  await tab(page, 'Participants').click()
  await page.getByRole('link', { name: 'Groups', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'New group' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Invented class' }).click()
  await expect(page.getByRole('cell', { name: STAY.participant_code })).toBeVisible()
  await expect(page.locator('main form')).toHaveCount(0)
  // The one in the note changes the study on the page, and nothing in it.
  await expect(page.locator('main').getByRole('button')).toHaveCount(1)
  await tab(page, 'Documents').click()
  await page.getByRole('link', { name: 'Deleted', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'Garden' })).toBeVisible()
  await expect(page.locator('main').getByRole('button', { name: /Recover/ })).toHaveCount(0)

  for (const name of ['Overview', 'Participants', 'Documents', 'Services']) {
    await tab(page, name).click()
    await expect(note(page, 'Example data')).toBeVisible()
  }
  await expect.poll(() => new Set(asked.map(({ route }) => route)).size).toBeGreaterThanOrEqual(7)
  expect(asked.filter(({ query }) => !query.includes('examples=true'))).toEqual([])

  await page.goto(`/#/staff/groups/${ID}`)
  await expect(page.getByRole('heading', { name: 'Invented class' })).toBeVisible()
  const before = asked.length
  await page.getByRole('button', { name: 'Show the real study' }).click()
  await expect(note(page, 'Real study')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Real class' })).toBeVisible()
  await expect(page.getByText('Invented class')).toHaveCount(0)
  expect(asked.slice(before).filter(({ query }) => query.includes('examples'))).toEqual([])

  // The choice lasts in this browser tab.
  await page.reload()
  await expect(page.getByRole('link', { name: 'Real class' })).toBeVisible()
  await page.getByRole('button', { name: 'Show the example data' }).click()
  await expect(page.getByRole('link', { name: 'Invented class' })).toBeVisible()
})

test('no note where there is only the real thing, nor for anyone else', async ({ page }) => {
  const asked = await answer(page)
  await enterAs(page, 'developer')
  await tab(page, 'Team').click()
  await expect(note(page, 'Example data')).toHaveCount(0)
  await openProfile(page)
  await page.getByText('What you can do').click()
  await expect(page.getByText('See the example data')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()

  await viewAs(page, 'Researcher')
  const before = asked.length
  await tab(page, 'Participants').click()
  await page.getByRole('link', { name: 'Groups', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Real class' })).toBeVisible()
  await expect(page.getByRole('button', { name: /example data|real study/ })).toHaveCount(0)
  expect(asked.slice(before).filter(({ query }) => query.includes('examples'))).toEqual([])
})
