import { expect, test } from '@playwright/test'
import { SESSION, SUPABASE_USER as USER, openProfile, signIn, supabase } from './supabase.js'

// Sign-in, with Supabase Auth answered by the test: the screens and what happens to the text, not
// Supabase itself.

test('sign in, stay signed in after a reload, and sign out', async ({ page }) => {
  await supabase(page)
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible()

  await page.reload()
  await openProfile(page)
  await expect(page.getByText(USER.email)).toBeVisible()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await openProfile(page)
  await expect(page.getByText('You are not signed in.')).toBeVisible()
})

test("a guest's text survives signing in; signing out asks before losing it", async ({ page }) => {
  await supabase(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Start dictating' }).click()
  const edited = page.locator('#pane-edited')
  await expect(edited).toContainText('So I think the main point', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Stop dictating' }).click()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible({
    timeout: 20_000,
  })

  await signIn(page)
  await expect(edited).toContainText('So I think the main point')

  await openProfile(page)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByText('What is not saved yet will be lost.')).toBeVisible()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('alert').getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByText('Your text will appear here.')).toBeVisible()
})

test('a wrong password says so', async ({ page }) => {
  await supabase(page, {
    token: { status: 400, json: { code: 'invalid_credentials', message: 'Invalid' } },
  })
  await page.goto('/')
  await signIn(page)
  await expect(page.getByRole('alert')).toContainText('do not match')
})

test('create an account that has to be confirmed by e-mail', async ({ page }) => {
  const asked = await supabase(page, { signup: { json: SESSION.user } })
  await page.goto('/#/sign-up')
  await page.getByLabel('Email').fill(USER.email)
  await page.getByLabel('Password').fill('short')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('alert')).toContainText('at least 8 characters')
  expect(asked).toHaveLength(0)

  await page.getByLabel('Password').fill('correct horse')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await expect(page.getByText(USER.email)).toBeVisible()
})

test('ask for a new password, and choose it from the e-mail link', async ({ page }) => {
  const asked = await supabase(page)
  await page.goto('/#/forgot-password')
  await page.getByLabel('Email').fill(USER.email)
  await page.getByRole('button', { name: 'Send link' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()

  await page.goto('about:blank')
  await page.goto(
    '/#access_token=e30.e30.e30&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery',
  )
  await page.getByLabel('New password').fill('a new password')
  await page.getByRole('button', { name: 'Save password' }).click()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible()
  expect(asked.at(-1)).toMatchObject({ path: 'user', body: { password: 'a new password' } })
})

test('an expired e-mail link says so', async ({ page }) => {
  await supabase(page)
  await page.goto('/#error=access_denied&error_code=otp_expired&error_description=x')
  await expect(page.getByRole('alert')).toContainText('expired')
})

test('the site works for guests when Supabase is down', async ({ page }) => {
  await page.route('http://supabase.test/**', (route) => route.abort())
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible()
  await signIn(page)
  await expect(page.getByRole('alert')).toContainText('Could not reach the server')
})
