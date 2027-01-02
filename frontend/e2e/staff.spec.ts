import { expect, test, type Page } from '@playwright/test'
import { enterAs, me, openProfile, signIn, supabase, viewAs } from './supabase.js'

// Who sees the research team's area. Supabase and GET /me are answered by the test; the real checks
// are on the server (backend/tests/test_route_access_db.py).

const area = (page: Page) => page.getByRole('heading', { name: 'Research', exact: true })
const menu = (page: Page) => page.getByRole('navigation', { name: 'Main' }).getByRole('link')

test('a participant sees no sign of the area, and dictates with an old choice saved', async ({
  page,
}) => {
  // This service does not exist: if the choice were sent, the recording would be refused.
  await page.addInitScript(() =>
    localStorage.setItem('writealoud.testProviders', '{"asr":"gone","llm":"gone"}'),
  )
  await enterAs(page, 'participant')
  await expect(area(page)).toHaveCount(0)
  await openProfile(page)
  await expect(page.getByText('Role:')).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'View as' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Test services' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Close' }).click()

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
  await expect(area(page)).toHaveCount(0)
})

for (const [role, name, adminOnly] of [
  ['researcher', 'Researcher', 3],
  ['admin', 'Administrator', 0],
  ['developer', 'Developer', 0],
] as const)
  test(`a ${role} opens the area with the tabs of the role`, async ({ page }) => {
    await enterAs(page, role)
    await openProfile(page)
    await expect(page.getByText(`Role: ${name}`)).toBeVisible()
    await page.getByText('What you can do').click()
    await expect(page.getByText('Export data as CSV')).toBeVisible()
    await expect(page.getByText('Administrators only')).toHaveCount(adminOnly)
    await page.getByRole('button', { name: 'Close' }).click()

    const tabs = page.getByRole('navigation', { name: 'Research area' }).getByRole('link')
    await expect(tabs).toHaveText(
      ['Overview', 'Participants', 'Documents', 'Costs', 'Team'].slice(0, adminOnly ? 3 : 5),
    )
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true)
  })

test('a choice of services the team left from before is not sent', async ({ page }) => {
  // This service does not exist: if the choice were sent, the recording would be refused.
  await page.addInitScript(() =>
    localStorage.setItem('writealoud.testProviders', '{"asr":"gone","llm":"gone"}'),
  )
  await enterAs(page, 'admin')
  await viewAs(page, 'User')
  await page.getByRole('button', { name: 'Start dictating' }).click()
  await expect(page.locator('#pane-edited')).toContainText('So I think', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Stop dictating' }).click()
})

test("the area is the team's home page, even with a slow server", async ({ page }) => {
  await enterAs(page, 'researcher')
  await expect(page).toHaveURL(/\/#\/$/)
  await expect(menu(page)).toHaveCount(0)

  // Opened again: the writing screen never shows first.
  await page.route(/127\.0\.0\.1:\d+\/me$/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500))
    await route.fallback()
  })
  await page.reload()
  await expect(page.locator('main').getByRole('status')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeHidden()
  await expect(area(page)).toBeVisible()
})

test('the first sign-in in a browser waits for the role, without the writing screen', async ({
  page,
}) => {
  await supabase(page)
  await me(page, 'admin')
  await page.goto('/')
  await page.route(/127\.0\.0\.1:\d+\/me$/, async (route) => {
    await new Promise((done) => setTimeout(done, 1500))
    await route.fallback()
  })
  await signIn(page)
  await expect(page.locator('main').getByRole('status')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeHidden()
  await expect(menu(page)).toHaveCount(0)
  await expect(area(page)).toBeVisible()
})

test('an administrator looks through the profiles below, and comes back', async ({ page }) => {
  await enterAs(page, 'admin')
  const team = page.getByRole('link', { name: 'Team', exact: true })
  await expect(team).toBeVisible()
  await expect(page.getByText('Viewing as:')).toHaveCount(0)

  await viewAs(page, 'Researcher')
  await expect(page.getByText('Viewing as: Researcher')).toBeVisible()
  await expect(area(page)).toBeVisible()
  await expect(team).toHaveCount(0)
  await expect(menu(page)).toHaveCount(0)

  await viewAs(page, 'User')
  await expect(page.getByText('Viewing as: User')).toBeVisible()
  await expect(area(page)).toHaveCount(0)
  await expect(menu(page)).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible()

  await page.reload()
  await expect(page.getByText('Viewing as: User')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible()

  await page.getByRole('button', { name: 'Back to Administrator' }).click()
  await expect(team).toBeVisible()
  await expect(page.getByText('Viewing as:')).toHaveCount(0)
})

test('a new sign-in starts from the own profile; a researcher has one view below', async ({
  page,
}) => {
  await enterAs(page, 'researcher')
  await openProfile(page)
  const views = page.getByRole('region', { name: 'View as' }).getByRole('button')
  await expect(views).toHaveText(['Researcher (your profile)', 'User'])
  await page.getByRole('button', { name: 'Close' }).click()

  await viewAs(page, 'User')
  await openProfile(page)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await signIn(page)
  await expect(area(page)).toBeVisible()
})

test('a recording goes on behind the area, with a way back to it', async ({ page }) => {
  await enterAs(page, 'admin')
  await viewAs(page, 'User')
  await page.getByRole('button', { name: 'Start dictating' }).click()
  await expect(page.getByText('Listening', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back to Administrator' }).click()
  await expect(area(page)).toBeVisible()
  await page.getByRole('button', { name: 'Go to the recording' }).click()
  await expect(page.locator('#pane-edited')).toContainText('So I think', { timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Stop dictating' })).toBeVisible()
})

test('the writing screen goes on when GET /me fails', async ({ page }) => {
  await supabase(page)
  await page.route(/127\.0\.0\.1:\d+\/me$/, (route) => route.abort())
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible()
  await expect(area(page)).toHaveCount(0)
})
