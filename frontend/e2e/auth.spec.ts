import { expect, test, type Page } from '@playwright/test'

// Sign-in, with Supabase Auth answered by the test: the screens and what happens to the text, not
// Supabase itself.

const USER = { id: '6f0f3a52-8a3e-4b1c-9a51-1f6f0f0c7a10', email: 'ana@example.com' }
const SESSION = {
  access_token: 'e30.e30.e30',
  token_type: 'bearer',
  expires_in: 3600,
  refresh_token: 'refresh',
  user: { ...USER, aud: 'authenticated', role: 'authenticated' },
}

type Answer = { status?: number; json: unknown }

async function supabase(page: Page, answers: Record<string, Answer> = {}) {
  const asked: { path: string; body: unknown }[] = []
  const all: Record<string, Answer> = {
    token: { json: SESSION },
    logout: { json: {} },
    user: { json: SESSION.user },
    recover: { json: {} },
    ...answers,
  }
  await page.route('http://supabase.test/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.split('/').pop() ?? ''
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*, authorization',
      'access-control-allow-methods': '*',
      // The client reads error codes only from answers that carry the API version.
      'access-control-expose-headers': 'x-supabase-api-version',
      'x-supabase-api-version': '2024-01-01',
    }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    asked.push({ path, body: request.postDataJSON() })
    const { status = 200, json } = all[path] ?? { status: 404, json: {} }
    return route.fulfill({ status, headers, json })
  })
  return asked
}

const openProfile = (page: Page) => page.getByRole('button', { name: 'Profile' }).click()

async function signIn(page: Page) {
  await openProfile(page)
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByLabel('Email').fill(USER.email)
  await page.getByLabel('Password').fill('correct horse')
  await page.getByRole('button', { name: 'Sign in' }).click()
}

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

test("a guest's text survives signing in; signing out asks before clearing it", async ({
  page,
}) => {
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
  await expect(page.getByText('The text on screen will be cleared.')).toBeVisible()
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
