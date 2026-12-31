import { expect, test, type Page } from '@playwright/test'
import { SUPABASE_USER, enterAs, me, serve, supabase } from './supabase.js'

// The team's page, and following an invitation. The server's answers are the
// test's; the rules themselves are tested in backend/tests/test_team_db.py.

const ME = {
  id: SUPABASE_USER.id,
  name: 'Coordinator',
  role: 'admin',
  you: true,
  last_sign_in: null,
}
const OTHER = {
  id: '0d1f0f0e-1111-4222-8333-444455556666',
  name: 'Research assistant 1',
  role: 'researcher',
  you: false,
  last_sign_in: '2026-12-19T15:00:00Z',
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
  await expect(page.getByRole('cell', { name: 'Expired' })).toBeVisible()

  // Not possible yet, in the example either.
  await page.getByRole('button', { name: 'Invite someone' }).click()
  await page.getByRole('button', { name: 'By e-mail' }).click()
  await expect(page.getByText('does not work yet')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Send invitation' })).toBeDisabled()
  await page.getByRole('button', { name: 'By link' }).click()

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

  await page.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const row = page.getByRole('row', { name: new RegExp(INVITE.name) })
  await expect(row).toContainText('Invitation pending')
  await expect(page.getByRole('row', { name: new RegExp(OTHER.name) })).toContainText('2026')

  // Anywhere on the row.
  await row.getByText('Invitation pending').click()
  await page.getByRole('button', { name: 'Cancel invitation' }).click()
  await expect(row).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('someone is edited in a dialog, and the last administrator stays', async ({ page }) => {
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

  const row = page.getByRole('row', { name: new RegExp(OTHER.name) })
  const edit = page.getByRole('button', { name: `Edit ${OTHER.name}` })
  const dialog = page.getByRole('dialog')
  await edit.click()
  await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()
  await dialog.getByLabel('Role').selectOption('admin')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(edit).toBeFocused()
  await expect(row).toContainText('Researcher')
  expect(asked.filter(({ route }) => route.startsWith('PATCH'))).toEqual([])

  await edit.click()
  await dialog.getByLabel('Role').selectOption('admin')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(row).toContainText('Administrator')

  await page.getByRole('button', { name: `Edit ${ME.name}` }).click()
  await dialog.getByRole('button', { name: 'Remove from the team' }).click()
  await expect(dialog).toContainText('become a participant again')
  await dialog.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('only administrator')
})

test('a developer is shown, with no way to change that role, and can be invited', async ({
  page,
}) => {
  const developer = { ...OTHER, name: 'Somebody', role: 'developer' }
  await serve(page, { 'GET /staff/team': { members: [ME, developer], invites: [] } })
  await enterAs(page, 'admin')
  await openTab(page, 'Team')

  const row = page.getByRole('row', { name: /Somebody/ })
  await expect(row.getByRole('cell', { name: 'Developer' })).toBeVisible()
  await expect(row.getByRole('button')).toHaveCount(0)
  await page.getByRole('button', { name: `Edit ${ME.name}` }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('option')).toHaveText(['Researcher', 'Administrator'])
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Invite someone' }).click()
  await expect(dialog.getByLabel('Role').getByRole('option')).toHaveText([
    'Researcher',
    'Administrator',
    'Developer',
  ])
})

test('the list is searched, filtered and sorted, by name at first', async ({ page }) => {
  await serve(page, {
    'GET /staff/team': { members: [OTHER, ME], invites: [{ ...INVITE, name: 'André' }] },
  })
  await enterAs(page, 'admin')
  await openTab(page, 'Team')

  const names = page.locator('tbody tr td:first-child')
  await expect(names).toHaveText(['André', 'Coordinator (you)', 'Research assistant 1'])
  await expect(page.getByRole('columnheader', { name: 'Sort by Name' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  )
  await page.getByRole('button', { name: 'Sort by Name' }).click()
  await expect(names).toHaveText(['Research assistant 1', 'Coordinator (you)', 'André'])
  await page.getByRole('button', { name: 'Sort by Last sign-in' }).click()
  await expect(names.first()).toHaveText('Research assistant 1')

  const search = page.getByRole('search')
  await search.getByRole('searchbox').fill('andre')
  await expect(names).toHaveText(['André'])
  await search.getByLabel('Status').selectOption('On the team')
  await expect(page.getByText('Nobody matches these filters.')).toBeVisible()
  await search.getByRole('button', { name: 'Clear filters' }).click()
  await search.getByLabel('Role').selectOption('Administrator')
  await expect(names).toHaveText(['Coordinator (you)'])
})

test('times are in the time zone of Canada until another is chosen', async ({ page }) => {
  await serve(page, { 'GET /staff/team': { members: [OTHER], invites: [] } })
  await enterAs(page, 'admin')
  await openTab(page, 'Team')
  const row = page.getByRole('row', { name: new RegExp(OTHER.name) })
  await expect(row).toContainText('10:00')
  await expect(page.getByText('America/Toronto')).toBeVisible()

  await page.getByRole('button', { name: 'Profile' }).click()
  await page.getByLabel('Time zone').selectOption('Brazil (Brasília)')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(row).toContainText('12:00')
  await page.reload()
  await expect(row).toContainText('12:00')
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
