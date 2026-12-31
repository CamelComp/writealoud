import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { CORS, enterAs, serve } from './supabase.js'

// The CSV files, with invented rows. What is in each file is tested on the server
// (backend/tests/test_exports_db.py).

const FILE = '\ufeffrecording_id,transcript\r\nr1,"où, ""là""?"\r\n'

async function open(page: Page, answer: { body: string } | 'cut') {
  const asked = await serve(page, {
    'GET /staff/documents': { total: 0, page_size: 50, documents: [] },
    'GET /staff/exports': { documents: 2, recordings: 1234, measures: 3, events: 0 },
  })
  const files: string[] = []
  await page.route(/\/staff\/exports\/\w+/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const url = new URL(route.request().url())
    files.push(url.pathname + url.search)
    if (answer === 'cut') return route.abort('connectionreset')
    return route.fulfill({ headers: CORS, contentType: 'text/csv; charset=utf-8', ...answer })
  })
  await enterAs(page, 'researcher')
  await page.getByRole('link', { name: 'Documents', exact: true }).click()
  // The page before has the same filters and button.
  await expect(page.getByRole('heading', { name: 'Documents', exact: true })).toBeAttached()
  await page.getByLabel('Has a version at').selectOption('2')
  await page.getByRole('button', { name: 'Export', exact: true }).click()
  await expect(page.getByRole('row', { name: /Recordings/ })).toContainText('1,234')
  return { asked, files }
}

test('says how many rows, and gives the file without texts unless asked', async ({ page }) => {
  const { asked, files } = await open(page, { body: FILE })
  // With the filters of the page it was opened from.
  expect(asked.findLast(({ route }) => route === 'GET /staff/exports')?.query).toBe('?level=2')

  const field = await page.getByLabel('Made for').boundingBox()
  expect(field!.x + field!.width).toBeLessThanOrEqual(page.viewportSize()!.width)

  const download = async (name: string) => {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name }).click(),
    ])
    return file
  }
  const plain = await download('Download Recordings')
  expect(plain.suggestedFilename()).toMatch(/^writealoud-recordings-\d{4}-\d\d-\d\d\.csv$/)
  expect(await readFile(await plain.path(), 'utf8')).toBe(FILE)
  await expect(page.getByText('Recordings: downloaded.')).toBeVisible()
  expect(files.at(-1)).toBe('/staff/exports/recordings?level=2&separator=comma&texts=false')

  await page.getByLabel('Include titles, transcripts and texts').check()
  await page.getByLabel('Made for').selectOption('semicolon')
  const full = await download('Download Recordings')
  expect(full.suggestedFilename()).toContain('recordings-with-texts-')
  expect(files.at(-1)).toBe('/staff/exports/recordings?level=2&separator=semicolon&texts=true')
  await download('Download Events')
  expect(files.at(-1)).toContain('texts=false')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
})

for (const [what, answer] of [
  ['a cut connection', 'cut'],
  ['a file the server did not finish', { body: `${FILE}THIS FILE IS INCOMPLETE\r\n` }],
] as const)
  test(`${what} saves nothing`, async ({ page }) => {
    await open(page, answer)
    let saved = false
    page.on('download', () => (saved = true))
    await page.getByRole('button', { name: 'Download Recordings' }).click()
    await expect(page.getByRole('alert')).toContainText('nothing was saved')
    expect(saved).toBe(false)
  })
