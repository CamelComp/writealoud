import { expect, test, type Page } from '@playwright/test'
import { SUPABASE_USER, signIn, supabase } from './supabase.js'

// My documents in the browser. Supabase and the documents API are answered by the test; the real
// API is tested against Postgres in backend/tests/test_documents_db.py.

type Doc = { id: string; title: string; revision: number; level: number; segments: object[] }

const ID = '0b6f1f9e-58a4-4c3e-9a51-2a4b8e0e3d11'

async function documentsApi(page: Page, docs: Doc[]) {
  const out = (d: Doc) => ({
    ...d,
    language: 'en',
    levels: d.segments.length ? [2] : [],
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    preview: 'Preview of the text',
    segment_count: d.segments.length,
  })
  await page.route(/127\.0\.0\.1:\d+\/documents/, async (route) => {
    const request = route.request()
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*, authorization, content-type',
      'access-control-allow-methods': '*',
    }
    const reply = (status: number, json?: unknown) => route.fulfill({ status, headers, json })
    const id = new URL(request.url()).pathname.split('/')[2]
    const doc = docs.find((d) => d.id === id)
    const method = request.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (!id && method === 'GET') return reply(200, docs.map(out))
    if (!id) {
      const made = { id: ID, title: '', revision: 0, level: 2, segments: [] }
      docs.push(made)
      return reply(201, out(made))
    }
    if (!doc) return reply(404, { detail: 'not_found' })
    if (method === 'DELETE') {
      docs.splice(docs.indexOf(doc), 1)
      return route.fulfill({ status: 204, headers })
    }
    if (method === 'PATCH') doc.title = (request.postDataJSON() as { title: string }).title
    if (method === 'PUT') {
      doc.segments = (request.postDataJSON() as { segments: object[] }).segments
      doc.revision += 1
    }
    return reply(200, out(doc))
  })
}

const essay = (): Doc => ({
  id: ID,
  title: 'My essay',
  revision: 1,
  level: 2,
  segments: [
    {
      id: '6f0f3a52-8a3e-4b1c-9a51-1f6f0f0c7a11',
      position: 0,
      raw_transcript: 'so the saved words',
      level: 2,
      language: 'en',
      incomplete: false,
      texts: { 2: 'The saved words.' },
      created_at: '2026-12-01T10:00:00Z',
    },
  ],
})

test("a guest's text is saved when they sign in, and is there after a reload", async ({ page }) => {
  await supabase(page)
  const docs: Doc[] = []
  await documentsApi(page, docs)
  await page.goto('/')
  await page.getByRole('button', { name: 'Start dictating' }).click()
  const edited = page.locator('#pane-edited')
  await expect(edited).toContainText('So I think the main point', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Stop dictating' }).click()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible({
    timeout: 20_000,
  })
  expect(docs).toEqual([])

  await signIn(page)
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`#/write/${ID}$`))
  await page.reload()
  await expect(edited).toContainText('So I think the main point')
  expect(docs).toHaveLength(1)
})

test('open, rename and delete a document from the list', async ({ page }) => {
  await supabase(page)
  const docs = [essay()]
  await documentsApi(page, docs)
  await page.goto('/#/documents')
  // Documents need an account: the sign-in form comes first, then the list.
  await page.getByLabel('Email').fill(SUPABASE_USER.email)
  await page.getByLabel('Password').fill('correct horse')
  await page.getByRole('button', { name: 'Sign in' }).click()

  await page.getByRole('button', { name: 'Rename My essay' }).click()
  await page.getByLabel('Document title').last().fill('Final essay')
  await page.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('link', { name: 'Final essay' }).click()
  await expect(page.locator('#pane-edited')).toContainText('The saved words.')
  await expect(page.getByLabel('Document title')).toHaveValue('Final essay')

  await page.getByRole('link', { name: 'Documents', exact: true }).click()
  await page.getByRole('button', { name: 'Delete Final essay' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('30 days')
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('No documents yet.')).toBeVisible()
})

test('a guest downloads the text as a Word file', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Start dictating' }).click()
  await expect(page.locator('#pane-edited')).toContainText('So I think', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Stop dictating' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download .docx' }).click({ timeout: 20_000 })
  expect((await download).suggestedFilename()).toMatch(/^writealoud-.*\.docx$/)
  await expect(page.getByRole('link', { name: 'Documents', exact: true })).toHaveCount(0)
})
