import { expect, test, type Page } from '@playwright/test'
import { enterAs, serve } from './supabase.js'

// Participants, their documents and the trash, with invented data. Which rows come back for which
// filter is tested on the server (backend/tests/test_study_db.py).

const CODE = 'P-7K3QX9MD'
const ID = '3c1c1c1e-1111-4222-8333-444455556666'
const COUNTS = { recordings: 2, speech_ms: 90_000, untimed: 1, levels: [1, 3] }
const TIMES = { created_at: '2026-12-01T15:00:00Z', last_recording_at: '2026-12-02T15:00:00Z' }
const RECORDING = {
  id: 'r1',
  created_at: '2026-12-01T15:00:00Z',
  level: 1,
  style: null,
  language: 'en',
  incomplete: false,
  asr_model: 'some-asr',
  llm_model: 'some-llm',
  prompt_version: 'level-1.v3',
  speech_ms: 60_000,
  asr_latency_ms: null,
  llm_latency_ms: 850,
  ai_text: 'First answer about the trip.',
  current_text: 'The trip was good.',
  versions: [
    { level: 1, model: null, prompt_version: null },
    { level: 3, model: 'other-llm', prompt_version: 'level-3.v2' },
  ],
}
const DOCUMENT = {
  id: ID,
  participant_code: CODE,
  title: 'My trip',
  language: 'en',
  level: 1,
  created_at: TIMES.created_at,
  updated_at: TIMES.created_at,
  versions: [
    { id: 'said', text: 'um the trip was good', recordings: 2 },
    { id: '1', text: 'The trip was good.', recordings: 2 },
    { id: '3', text: 'It was a good trip.', recordings: 1 },
  ],
  recordings: [
    RECORDING,
    { ...RECORDING, id: 'r2', incomplete: true, llm_model: null, speech_ms: null, ai_text: null },
  ],
}

const study = (page: Page) =>
  serve(page, {
    'GET /staff/participants': {
      total: 60,
      page_size: 50,
      participants: [
        { code: CODE, first_recording_at: TIMES.created_at, documents: 1, ...TIMES, ...COUNTS },
      ],
    },
    'GET /staff/documents': {
      total: 1,
      page_size: 50,
      documents: [
        {
          id: ID,
          participant_code: CODE,
          title: 'My trip',
          has_manual_edit: false,
          ...TIMES,
          ...COUNTS,
        },
      ],
    },
    [`GET /staff/documents/${ID}`]: DOCUMENT,
  })

const research = (page: Page) => page.getByRole('link', { name: 'Research', exact: true }).click()

test('from a participant to a text and back, with the filters', async ({ page }) => {
  const asked = await study(page)
  await enterAs(page, 'researcher')
  await research(page)
  await expect(page.getByText('1 recording has no known duration')).toBeVisible()
  await expect(page.getByText('1 to 50 of 60')).toBeVisible()
  // The trash is an administrator's.
  await expect(page.getByRole('link', { name: 'Trash' })).toHaveCount(0)

  await page.getByLabel('Has a version at').selectOption('3')
  await page.getByRole('link', { name: 'Sort by Minutes spoken' }).click()
  await expect
    .poll(() => asked.at(-1)?.query)
    .toBe('?level=3&sort=speech&descending=true&page=1&recorded=false')
  await expect(page.getByLabel('Only people with recordings')).toBeChecked()

  await page.getByRole('link', { name: `Documents of ${CODE}` }).click()
  await expect(page.getByLabel('Participant code')).toHaveValue(CODE)
  await expect(page.getByLabel('Has a version at')).toHaveValue('3')

  await expect(page.getByRole('cell', { name: 'My trip' })).toBeVisible()

  // Only the table scrolls sideways, not the page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.getByRole('link', { name: /Open the document of/ }).click()
  await expect(page.getByRole('heading', { name: `Document of ${CODE}` })).toBeVisible()
  await expect(page.getByRole('article', { name: 'What was said' })).toContainText('um the trip')
  await expect(page.getByRole('article', { name: 'Maximum' })).toContainText(
    'Has 1 of 2 recordings',
  )
  await expect(page.getByRole('article', { name: 'Edited by hand' })).toHaveCount(0)
  await expect(page.getByText('Maximum: other-llm, level-3.v2').first()).toBeVisible()
  // The first answer is not the text now: both, each named.
  await expect(page.getByRole('article', { name: 'Recording 1: first answer' })).toContainText(
    'First answer about the trip.',
  )
  await expect(page.getByRole('article', { name: 'Recording 1: text now' })).toBeVisible()
  await expect(page.getByRole('article', { name: /Recording 2/ })).toHaveCount(0)
  // Nothing the participant wrote is in the address.
  expect(page.url()).toMatch(new RegExp(`#/staff/documents/${ID}\\?`))

  await page.getByRole('checkbox', { name: 'Maximum' }).uncheck()
  await expect(page.getByRole('article', { name: 'Maximum' })).toHaveCount(0)

  await page.getByRole('link', { name: 'All documents' }).click()
  await expect(page.getByLabel('Participant code')).toHaveValue(CODE)
  await page.getByRole('link', { name: 'Participants', exact: true }).click()
  await expect(page.getByLabel('Has a version at')).toHaveValue('3')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByLabel('Participant code')).toHaveValue('')
})

test('part of a code is enough to find someone', async ({ page }) => {
  const asked = await study(page)
  await enterAs(page, 'researcher')
  await research(page)
  await page.getByLabel('Participant code').fill(' 7k3 ')
  await page.getByLabel('Participant code').press('Enter')
  await expect.poll(() => asked.at(-1)?.query).toContain('participant=7K3&')
})

test('an administrator recovers a document without seeing its text', async ({ page }) => {
  let documents = [
    {
      id: ID,
      participant_code: CODE,
      title: '',
      created_at: TIMES.created_at,
      deleted_at: new Date().toISOString(),
      erased_at: new Date(Date.now() + 29.5 * 24 * 60 * 60 * 1000).toISOString(),
      recordings: 2,
      speech_ms: 90_000,
    },
  ]
  await serve(page, {
    'GET /staff/trash': () => ({ total: documents.length, page_size: 50, documents }),
    [`POST /staff/trash/${ID}/recover`]: () => {
      documents = []
      return null
    },
  })
  await enterAs(page, 'admin')
  await research(page)
  await page.getByRole('link', { name: 'Trash' }).click()
  await expect(page.getByRole('row', { name: new RegExp(CODE) })).toContainText('30')
  await expect(page.getByRole('cell', { name: 'Untitled' })).toBeVisible()
  await page.getByRole('button', { name: `Recover the document of ${CODE}` }).click()
  await page.getByRole('button', { name: 'Recover', exact: true }).click()
  await expect(page.getByRole('status')).toContainText(`back in the list of ${CODE}`)
  await expect(page.getByText('The trash is empty.')).toBeVisible()
})
