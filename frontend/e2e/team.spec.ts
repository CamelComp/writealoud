import { expect, test, type Page } from '@playwright/test'
import { SUPABASE_USER, enterAs, me, serve, supabase } from './supabase.js'

// The team's page, the access log, and following an invitation. The server's answers are the
// test's; the rules themselves are tested in backend/tests/test_team_db.py.

const ME = { id: SUPABASE_USER.id, name: 'Coordinator', role: 'admin', you: true }
const OTHER = {
  id: '0d1f0f0e-1111-4222-8333-444455556666',
  name: 'Research assistant 1',
  role: 'researcher',
  you: false,
}
const INVITE = {
  id: '9b1c1c1e-1111-4222-8333-444455556666',
  name: 'Research assistant 2',
  role: 'researcher',
  created_by: 'Coordinator',
  created_at: '2026-12-20T15:00:00Z',
  expires_at: '2026-12-27T15:00:00Z',
  expired: false,
}
const SECRET = 'an-invented_secret'
const OFFER = {
  name: 'Research assistant 2',
  role: 'researcher',
  expires_at: INVITE.expires_at,
  has_documents: false,
}

const openTab = async (page: Page, name: string) => {
  await page.getByRole('link', { name: 'Research', exact: true }).click()
  await page.getByRole('link', { name, exact: true }).click()
}

test('an administrator invites someone and cancels an invitation', async ({ page }) => {
  let invites = [{ ...INVITE, id: 'old', name: 'Somebody', expired: true }]
  const asked = await serve(page, {
    'GET /staff/team': () => ({ members: [ME, OTHER], invites }),
    'POST /staff/team/invites': () => {
      invites = [...invites, INVITE]
      return { status: 201, json: { ...INVITE, secret: SECRET } }
    },
    [`DELETE /staff/team/invites/${INVITE.id}`]: () => {
      invites = invites.filter(({ id }) => id !== INVITE.id)
      return null
    },
  })
  await enterAs(page, 'admin')
  await openTab(page, 'Team')
  await expect(page.getByText('Expired')).toBeVisible()

  await page.getByLabel('Name to recognize them').fill(INVITE.name)
  await page.getByLabel('Valid for').selectOption('14')
  await page.getByRole('button', { name: 'Make link' }).click()
  const link = page.getByRole('textbox', { name: `Invitation link for ${INVITE.name}` })
  await expect(link).toHaveValue(new RegExp(`/#/invite/${SECRET}$`))
  expect(asked.find(({ route }) => route.startsWith('POST'))?.body).toEqual({
    name: INVITE.name,
    role: 'researcher',
    days: 14,
  })

  const cancel = page.getByRole('button', { name: `Cancel the invitation of ${INVITE.name}` })
  await cancel.click()
  await expect(cancel).toHaveCount(0)
})

test('roles change only after confirming, and the last administrator stays', async ({ page }) => {
  let other = OTHER
  const asked = await serve(page, {
    'GET /staff/team': () => ({ members: [ME, other], invites: [] }),
    [`PATCH /staff/team/${OTHER.id}`]: () => {
      other = { ...OTHER, role: 'admin' }
      return null
    },
    [`DELETE /staff/team/${ME.id}`]: { status: 409, json: { detail: 'last_admin' } },
  })
  await enterAs(page, 'admin')
  await openTab(page, 'Team')

  const role = page.getByRole('combobox', { name: `Role of ${OTHER.name}` })
  await role.selectOption('admin')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(role).toHaveValue('researcher')
  expect(asked.filter(({ route }) => route.startsWith('PATCH'))).toEqual([])

  await role.selectOption('admin')
  await page.getByRole('button', { name: 'Change role' }).click()
  await expect(role).toHaveValue('admin')
  await expect(role).toBeEnabled()

  await page.getByRole('button', { name: `Remove ${ME.name}` }).click()
  await expect(page.getByRole('alertdialog')).toContainText('become a participant again')
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('only administrator')
})

test('a developer is shown, with no way to change or give that role', async ({ page }) => {
  const developer = { ...OTHER, name: 'Somebody', role: 'developer' }
  await serve(page, { 'GET /staff/team': { members: [ME, developer], invites: [] } })
  await enterAs(page, 'admin')
  await openTab(page, 'Team')

  const row = page.getByRole('row', { name: /Somebody/ })
  await expect(row.getByRole('cell', { name: 'Developer' })).toBeVisible()
  await expect(row.getByRole('combobox')).toHaveCount(0)
  await expect(row.getByRole('button')).toHaveCount(0)
  await expect(page.getByRole('option', { name: 'Administrator' })).toHaveCount(2)
  await expect(page.getByRole('option', { name: 'Developer' })).toHaveCount(0)
})

test('the access log is filtered and paged', async ({ page }) => {
  const entry = (id: number, action: string, more: object = {}) => ({
    id,
    created_at: '2026-12-20T15:00:00Z',
    actor_name: 'Coordinator',
    by_hand: false,
    action,
    participant_code: null,
    document_id: null,
    subject_name: null,
    details: {},
    ...more,
  })
  const asked = await serve(page, {
    'GET /staff/access-log': (_: unknown, url: URL) =>
      url.searchParams.has('before')
        ? {
            entries: [
              entry(1, 'role_changed', {
                by_hand: true,
                details: { from: 'participant', to: 'admin' },
              }),
            ],
            next_before: null,
          }
        : {
            entries: [entry(9, 'invite_created', { subject_name: 'Research assistant 1' })],
            next_before: 9,
          },
  })
  await enterAs(page, 'admin')
  await openTab(page, 'Access log')
  await expect(page.getByRole('row', { name: /Made an invitation/ })).toContainText('assistant 1')
  await expect(page.getByText(/Times are in your time zone: \S+/)).toBeVisible()

  await page.getByRole('button', { name: 'Older' }).click()
  await expect(page.getByRole('row', { name: /Command line/ })).toContainText(
    'Participant → Administrator',
  )
  await page.getByRole('button', { name: 'Newer' }).click()
  await page.getByLabel('Show').selectOption('invite_created')
  await expect.poll(() => asked.at(-1)?.query).toBe('?action=invite_created')
})

test('an invitation waits while the person signs in, and asks before accepting', async ({
  page,
}) => {
  await supabase(page)
  await me(page, 'researcher')
  const asked = await serve(page, {
    'POST /invites/check': OFFER,
    'POST /invites/accept': { role: 'researcher' },
  })
  await page.goto(`/#/invite/${SECRET}`)
  await expect(page.getByRole('heading', { name: 'Join the research team' })).toBeVisible()
  // The secret does not stay in the address or the history.
  await expect(page).toHaveURL(/#\/invite$/)
  await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click()
  await page.getByLabel('Email').fill(SUPABASE_USER.email)
  await page.getByLabel('Password').fill('correct horse')
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page.getByText('This account will be for the research team')).toBeVisible()
  await expect(page.getByText('You stop counting as a participant')).toHaveCount(0)
  expect(asked.map(({ route }) => route)).not.toContain('POST /invites/accept')
  await page.getByRole('button', { name: 'Accept and join' }).click()
  await expect(page.getByRole('heading', { name: 'Research', exact: true })).toBeVisible()
  expect(asked.map(({ route }) => route)).toContain('POST /invites/accept')
})

test('a used invitation says so, and Not now leaves everything as it was', async ({ page }) => {
  let used = true
  const asked = await serve(page, {
    'POST /invites/check': () =>
      used ? { status: 409, json: { detail: 'invite_used' } } : { ...OFFER, has_documents: true },
  })
  await enterAs(page, 'participant')
  await page.goto(`/#/invite/${SECRET}`)
  await expect(page.getByRole('alert')).toContainText('already used')

  used = false
  await page.getByRole('button', { name: 'Go to Write' }).click()
  await page.goto('/#/invite/another-one')
  // They have texts, which would leave the study.
  await expect(page.getByText('You stop counting as a participant')).toBeVisible()
  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible()
  expect(asked.map(({ route }) => route)).not.toContain('POST /invites/accept')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible()
})
