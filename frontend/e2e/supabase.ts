import type { Page } from '@playwright/test'

// Supabase Auth, answered by the test.

export const SUPABASE_USER = {
  id: '6f0f3a52-8a3e-4b1c-9a51-1f6f0f0c7a10',
  email: 'ana@example.com',
}
export const SESSION = {
  access_token: 'e30.e30.e30',
  token_type: 'bearer',
  expires_in: 3600,
  refresh_token: 'refresh',
  user: { ...SUPABASE_USER, aud: 'authenticated', role: 'authenticated' },
}

type Answer = { status?: number; json: unknown }

export async function supabase(page: Page, answers: Record<string, Answer> = {}) {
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

export const openProfile = (page: Page) => page.getByRole('button', { name: 'Profile' }).click()

export async function signIn(page: Page) {
  await openProfile(page)
  await page.getByRole('link', { name: 'Sign in' }).click()
  await page.getByLabel('Email').fill(SUPABASE_USER.email)
  await page.getByLabel('Password').fill('correct horse')
  await page.getByRole('button', { name: 'Sign in' }).click()
}
