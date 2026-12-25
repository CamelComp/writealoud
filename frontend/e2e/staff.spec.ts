import { expect, test, type Page } from '@playwright/test'
import { me, openProfile, signIn, supabase, type Role } from './supabase.js'

// Who sees the research team's area. Supabase and GET /me are answered by the test; the real checks
// are on the server (backend/tests/test_route_access_db.py).

const researchLink = (page: Page) => page.getByRole('link', { name: 'Research', exact: true })

async function enterAs(page: Page, role: Role) {
  await supabase(page)
  await me(page, role)
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('link', { name: 'Documents', exact: true })).toBeVisible()
}

test('a participant sees no sign of the area, and dictates with an old choice saved', async ({
  page,
}) => {
  // This service does not exist: if the choice were sent, the recording would be refused.
  await page.addInitScript(() =>
    localStorage.setItem('writealoud.testProviders', '{"asr":"gone","llm":"gone"}'),
  )
  await enterAs(page, 'participant')
  await expect(researchLink(page)).toHaveCount(0)
  await openProfile(page)
  await expect(page.getByText('Role:')).toHaveCount(0)
  await page.getByRole('button', { name: 'Close' }).click()

  await page.getByRole('link', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Language' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Test services' })).toHaveCount(0)

  await page.goto('/#/staff')
  await expect(page.getByRole('heading', { name: 'This page is not available' })).toBeVisible()
  await page.getByRole('link', { name: 'Go to Write', exact: true }).click()

  await page.getByRole('button', { name: 'Start dictating' }).click()
  await expect(page.locator('#pane-edited')).toContainText('So I think', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Stop dictating' }).click()
})

test('a guest gets the same message', async ({ page }) => {
  await supabase(page)
  await me(page, 'admin')
  await page.goto('/#/staff')
  await expect(page.getByRole('heading', { name: 'This page is not available' })).toBeVisible()
  await expect(researchLink(page)).toHaveCount(0)
})

for (const [role, name, adminOnly] of [
  ['researcher', 'Researcher', 4],
  ['admin', 'Administrator', 0],
] as const)
  test(`a ${role} opens the area and chooses the services`, async ({ page }) => {
    await enterAs(page, role)
    await openProfile(page)
    await expect(page.getByText(`Role: ${name}`)).toBeVisible()
    await page.getByRole('button', { name: 'Close' }).click()

    await researchLink(page).click()
    await page.getByRole('link', { name: 'Your access' }).click()
    await expect(page.getByRole('heading', { name: `Your role: ${name}` })).toBeVisible()
    await expect(page.getByText('Administrators only')).toHaveCount(adminOnly)

    await page.getByRole('link', { name: 'Settings' }).click()
    await expect(page.getByRole('combobox', { name: /speech recognition/i })).toHaveValue('fake')
  })

test('looking at the area does not stop a recording', async ({ page }) => {
  await enterAs(page, 'admin')
  await page.getByRole('button', { name: 'Start dictating' }).click()
  await expect(page.getByText('Listening', { exact: true })).toBeVisible()
  await researchLink(page).click()
  await expect(page.getByRole('heading', { name: 'Research', exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Write', exact: true }).click()
  await expect(page.locator('#pane-edited')).toContainText('So I think', { timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Stop dictating' })).toBeVisible()
})

test('the writing screen goes on when GET /me fails', async ({ page }) => {
  await supabase(page)
  await page.route(/127\.0\.0\.1:\d+\/me$/, (route) => route.abort())
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible()
  await expect(researchLink(page)).toHaveCount(0)
})
