import { expect, test } from '@playwright/test'
import { enterAs, openProfile, serve } from './supabase.js'

// Study groups with invented answers. The rules are tested on the server
// (backend/tests/test_groups_db.py).

const ID = '0b5a1c1e-6c0f-4e43-9a55-0a6f0f0c7a10'
const OTHER = '1b5a1c1e-6c0f-4e43-9a55-0a6f0f0c7a11'
const GROUP = {
  id: ID,
  name: 'Tuesday class',
  description: 'Pilot',
  join_code: 'K7M2QX',
  open: true,
  members: 1,
  created_at: '2026-11-02T10:00:00Z',
}
const STAY = {
  participant_code: 'P-7K3QX9MD',
  joined_at: '2026-11-03T10:00:00Z',
  left_at: null,
  by_team: false,
}

test('a participant reads the name of the group before joining', async ({ page }) => {
  const asked = await serve(page, {
    'GET /groups/mine': { group: 'Friday class' },
    'POST /groups/check': (body: unknown) =>
      (body as { code: string }).code === 'k7m-2qx'
        ? { group: 'Tuesday class', leaves: 'Friday class' }
        : { status: 404, json: { detail: 'code_refused' } },
    'POST /groups/join': { group: 'Tuesday class', leaves: 'Friday class' },
  })
  await enterAs(page, 'participant')
  await openProfile(page)
  const section = page.getByRole('region', { name: 'Study group' })
  await expect(section.getByRole('status')).toHaveText('You are in “Friday class”.')
  await section.getByRole('button', { name: 'I have a code for another group' }).click()

  await section.getByLabel('Group code').fill('nope')
  await page.keyboard.press('Enter')
  await expect(section.getByRole('alert')).toContainText('This code does not work')

  await section.getByLabel('Group code').fill('k7m-2qx')
  await page.keyboard.press('Enter')
  await expect(section).toContainText('Join “Tuesday class”?')
  await expect(section).toContainText('You will leave “Friday class”.')
  expect(asked.some(({ route }) => route.endsWith('/join'))).toBe(false)
  await expect(section.getByRole('button', { name: 'Join' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(section.getByRole('status')).toHaveText('Done. You are in “Tuesday class”.')
  // The code never goes in an address.
  expect(asked.every(({ query, route }) => !`${route}${query}`.includes('k7m'))).toBe(true)
})

test('guests and the team have no study group', async ({ page }) => {
  await serve(page, { 'GET /groups/mine': { group: null } })
  await page.goto('/')
  await openProfile(page)
  await expect(page.getByRole('region', { name: 'Study group' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await enterAs(page, 'researcher')
  await openProfile(page)
  await expect(page.getByText('Role: Researcher')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Study group' })).toHaveCount(0)
})

test('a researcher makes a group, adds someone, and closes it', async ({ page }) => {
  let group = { ...GROUP, members: 0 }
  let stays: object[] = []
  const asked = await serve(page, {
    'GET /staff/groups': () => ({ groups: [] }),
    'POST /staff/groups': (body: unknown) =>
      (body as { name: string }).name === 'Taken'
        ? { status: 409, json: { detail: 'name_taken' } }
        : group,
    [`GET /staff/groups/${ID}`]: () => ({ ...group, stays }),
    [`PATCH /staff/groups/${ID}`]: (body: unknown) => (group = { ...group, ...(body as object) }),
    [`POST /staff/groups/${ID}/code`]: () => (group = { ...group, join_code: 'P9R3TV' }),
    [`POST /staff/groups/${ID}/participants`]: () => {
      stays = [{ ...STAY, by_team: true }]
      return { left: 'Friday class' }
    },
    [`DELETE /staff/groups/${ID}/participants/P-7K3QX9MD`]: () => {
      stays = [{ ...STAY, left_at: '2026-11-05T10:00:00Z' }]
      return null
    },
  })
  await enterAs(page, 'researcher')
  await page.goto('/#/staff/groups')
  await expect(page.getByText('Do not put the condition of the study in it')).toBeVisible()
  await page.getByLabel('Name', { exact: true }).fill('Taken')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText('already a group with this name')
  await page.getByLabel('Name', { exact: true }).fill('Tuesday class')
  await page.keyboard.press('Enter')

  const code = page.getByRole('region', { name: 'Join code' })
  await expect(code).toContainText('K7M2QX')
  await code.getByRole('button', { name: 'Change the code' }).click()
  await expect(code).toContainText('P9R3TV')
  await code.getByRole('button', { name: 'Close' }).click()
  await expect(code).toContainText('Nobody can join with the code')

  await page.getByLabel('Participant code').fill('p-7k3qx9md')
  await page.keyboard.press('Enter')
  await expect(page.getByText('P-7K3QX9MD left “Friday class” and is in this group.')).toBeVisible()
  expect(asked.find(({ route }) => route.endsWith('/participants'))?.body).toEqual({
    code: 'P-7K3QX9MD',
  })
  await page.getByRole('button', { name: 'Remove P-7K3QX9MD' }).click()
  await expect(page.getByRole('row', { name: /P-7K3QX9MD/ })).toContainText('Nov 5')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
})

test('groups side by side, and one group as a filter', async ({ page }) => {
  const kept = (median: number | null, sample: number) =>
    [1, 2, 3].map((level) => ({ level, sample, median, low: null, high: null }))
  const totals = { participants: 3, documents: 4, recordings: 7, speech_ms: 150_000, untimed: 0 }
  const numbers = { totals, recordings_each: 2.5, kept: kept(0.9, 3), editing_ms: 1200 }
  const asked = await serve(page, {
    'GET /staff/groups': { groups: [GROUP, { ...GROUP, id: OTHER, name: 'Friday class' }] },
    'GET /staff/overview': (_: unknown, url: URL) => ({
      ...{ totals, days: [], by_week: false, outcomes: {}, uncounted: 0 },
      levels: [1, 2, 3].map((level) => ({ level, recorded: 1, versions: 1, participants: 1 })),
      kept: kept(0.9, 3),
      editing_ms: kept(1200, 3),
      groups: url.searchParams.has('group')
        ? []
        : [
            { id: ID, name: 'Tuesday class', ...numbers },
            {
              ...{ id: OTHER, name: 'Friday class', ...numbers },
              ...{ totals: { ...totals, participants: 2 }, kept: kept(null, 2) },
            },
            { id: null, name: null, ...numbers },
          ],
    }),
    'GET /staff/documents': { total: 0, page_size: 50, documents: [] },
  })
  await enterAs(page, 'researcher')
  await page.goto('/#/staff/overview')
  const compared = page.getByRole('region', { name: 'Groups side by side' }).first()
  await expect(compared.getByRole('row', { name: /Tuesday/ })).toContainText('90%n = 3')
  await expect(compared.getByRole('row', { name: /Friday/ })).toContainText('Not enough datan = 2')
  await expect(compared.getByRole('row', { name: /In no group/ })).toContainText('2.5')
  await compared.getByRole('link', { name: 'Tuesday class' }).click()
  await expect(page.getByRole('combobox', { name: 'Group' })).toHaveValue(ID)
  await expect(compared).toHaveCount(0)
  // The filter goes along to the other tabs.
  await page.getByRole('link', { name: 'Documents', exact: true }).last().click()
  await expect(page.getByRole('combobox', { name: 'Group' })).toHaveValue(ID)
  await expect.poll(() => asked.at(-1)?.query).toContain(`group=${ID}`)
})
