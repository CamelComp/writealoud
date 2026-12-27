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

export type Role = 'participant' | 'researcher' | 'admin' | 'developer'

const RESEARCHER = ['choose_providers', 'view_participants', 'export_data', 'manage_groups']
const ADMIN = [...RESEARCHER, 'view_costs', 'manage_team', 'view_access_log', 'recover_documents']
const VIEWS: Record<Role, Role[]> = {
  participant: [],
  researcher: ['participant'],
  admin: ['researcher', 'participant'],
  developer: ['researcher', 'participant'],
}
const PERMISSIONS: Record<Role, string[]> = {
  participant: [],
  researcher: RESEARCHER,
  admin: ADMIN,
  developer: [...ADMIN, 'see_examples'],
}

export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, content-type',
  'access-control-allow-methods': '*',
}

/** GET /me, answered as a server with accounts does. The test backend has none, so without this
    everyone may choose the services. */
export async function me(page: Page, role: Role) {
  await page.route(/127\.0\.0\.1:\d+\/me$/, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const signedIn = Boolean(request.headers().authorization)
    return route.fulfill({
      headers: CORS,
      json: {
        signed_in: signedIn,
        accounts: true,
        role: signedIn ? role : null,
        permissions: signedIn ? PERMISSIONS[role] : [],
        views: (signedIn ? VIEWS[role] : []).map((below) => ({
          role: below,
          permissions: PERMISSIONS[below],
        })),
      },
    })
  })
}

export type Answers = Record<string, unknown | ((body: unknown, url: URL) => unknown)>

/** Answers the server's own routes, by "METHOD /path". An answer may be `{ status, json }`. Returns
    what was asked, in order. */
export async function serve(page: Page, answers: Answers) {
  const asked: { route: string; query: string; body: unknown }[] = []
  await page.route(/127\.0\.0\.1:\d+\/(staff|invites|groups)\b/, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(request.url())
    const name = `${request.method()} ${url.pathname}`
    const body: unknown = request.postData() ? request.postDataJSON() : null
    asked.push({ route: name, query: url.search, body })
    const found = answers[name]
    const answer = typeof found === 'function' ? found(body, url) : found
    if (answer === undefined)
      return route.fulfill({ status: 404, headers: CORS, json: { detail: 'not_found' } })
    if (typeof answer === 'object' && answer && 'status' in answer && 'json' in answer)
      return route.fulfill({
        status: Number(answer.status),
        headers: CORS,
        json: answer.json as object,
      })
    if (answer === null) return route.fulfill({ status: 204, headers: CORS })
    return route.fulfill({ headers: CORS, json: answer as object })
  })
  return asked
}

/** Signs in. Home is the staff area for the team, the writing screen for everyone else. */
export async function enterAs(page: Page, role: Role) {
  await supabase(page)
  await me(page, role)
  await page.goto('/')
  await signIn(page)
  if (role === 'participant')
    await page.getByRole('link', { name: 'Documents', exact: true }).first().waitFor()
  else await page.getByRole('heading', { name: 'Research', exact: true }).waitFor()
}

/** Changes the view in the profile panel, which closes by itself. */
export async function viewAs(page: Page, name: 'User' | 'Researcher' | 'Administrator') {
  await openProfile(page)
  await page
    .getByRole('region', { name: 'View as' })
    .getByRole('button', { name: new RegExp(`^${name}`) })
    .click()
}
