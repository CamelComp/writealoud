import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

// The main flow on the writing screen, with Chrome's fake microphone and the backend's fake
// providers. The fake ASR plays a fixed script, one word per 300 ms of audio, and closes a final
// at the end of each sentence; the fake LLM drops fillers and repeated words and adds a period.
// So "so I think the main point is uh that students..." becomes "So I think the main point is
// that students...". These texts check the plumbing, not the quality of any real model.

const FIRST_SENTENCE_EDITED =
  'So I think the main point is that students they need more time to write.'
// Stop is pressed once the first sentence is edited, while the next words are still coming in:
// those become a short last final, so the text starts with the first sentence and may go on.
const STARTS_WITH_FIRST_SENTENCE = new RegExp(`^${FIRST_SENTENCE_EDITED.replace('.', '\\.')}( |$)`)

/** The transcript and edited text, as two panes on a wide screen or two tabs on a phone. */
function panes(page: Page, isMobile: boolean) {
  return {
    async said() {
      if (isMobile) await page.getByRole('tab', { name: /what you said/i }).click()
      return page.locator('#pane-original')
    },
    async edited() {
      if (isMobile) await page.getByRole('tab', { name: /^edited/i }).click()
      return page.locator('#pane-edited')
    },
  }
}

const startButton = (page: Page) => page.getByRole('button', { name: 'Start dictating' })
const stopButton = (page: Page) => page.getByRole('button', { name: 'Stop dictating' })

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('dictate, stop, and keep the edited text', async ({ page, isMobile }) => {
  const view = panes(page, isMobile)
  await expect(page.getByText('Your text will appear here.')).toBeVisible()

  await startButton(page).click()
  await expect(stopButton(page)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Listening', { exact: true })).toBeVisible()

  // Words stream into the transcript, then the edited text follows the first final.
  if (!isMobile) {
    await expect(await view.said()).toContainText('so I think the main point')
    await expect(await view.edited()).toContainText(FIRST_SENTENCE_EDITED, { timeout: 20_000 })
  } else {
    // On a phone the hidden "What you said" tab gets a dot when it changes.
    await expect(await view.edited()).toContainText(FIRST_SENTENCE_EDITED, { timeout: 20_000 })
    await expect(await view.said()).toContainText('so I think the main point is uh that students')
  }

  await stopButton(page).click()
  await expect(startButton(page)).toBeVisible({ timeout: 20_000 })
  await expect(startButton(page)).toHaveAttribute('aria-pressed', 'false')

  const edited = await view.edited()
  await expect(edited).toContainText(FIRST_SENTENCE_EDITED)
  await expect(edited).not.toContainText(' uh ')
  await expect(page.getByRole('button', { name: 'Undo last recording' })).toBeEnabled()
})

test('generate another level from what was said', async ({ page, isMobile }) => {
  const view = panes(page, isMobile)
  await recordFirstSentence(page, isMobile)

  // Medium is the default; Minimal has no version yet and offers to make one with POST /edit.
  await (await view.edited()).getByText('Minimal').click()
  await expect(page.getByText('There is no Minimal version yet.')).toBeVisible()
  await page.getByRole('button', { name: 'Generate Minimal version' }).click()
  await expect(await view.edited()).toContainText(FIRST_SENTENCE_EDITED)
  await expect(page.getByRole('radio', { name: /Minimal/ })).toBeChecked()
})

test('undo the recording, and clear with confirmation', async ({ page, isMobile }) => {
  const view = panes(page, isMobile)
  await recordFirstSentence(page, isMobile)

  await page.getByRole('button', { name: 'Undo last recording' }).click()
  await expect(page.getByText('Your text will appear here.')).toBeVisible()

  await recordFirstSentence(page, isMobile)
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page
    .getByRole('alertdialog', { name: 'Clear all the text?' })
    .getByRole('button', { name: 'Clear', exact: true })
    .click()
  await expect(await view.edited()).not.toContainText(FIRST_SENTENCE_EDITED)
  await page.getByRole('button', { name: 'Undo clear' }).click()
  await expect(await view.edited()).toContainText(FIRST_SENTENCE_EDITED)
})

test('download the edited text as .txt', async ({ page, isMobile }) => {
  await recordFirstSentence(page, isMobile)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download .txt' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^writealoud-\d{4}-\d{2}-\d{2}\.txt$/)
  const text = await readFile(await download.path(), 'utf8')
  expect(text).toMatch(STARTS_WITH_FIRST_SENTENCE)
  expect(text.endsWith('.\n')).toBe(true)
})

test('copy the edited text', async ({ page, context, isMobile }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await recordFirstSentence(page, isMobile)
  await page.getByRole('button', { name: 'Copy text' }).click()
  await expect(page.getByText('Copied', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    STARTS_WITH_FIRST_SENTENCE,
  )
})

test('start and stop with Alt+R', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard shortcut')
  await page.keyboard.press('Alt+KeyR')
  await expect(stopButton(page)).toBeVisible()
  await expect(page.locator('#pane-original')).toContainText('so I think')
  await page.keyboard.press('Alt+KeyR')
  await expect(startButton(page)).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('#pane-original')).toContainText('so I think')
})

test('discard a recording', async ({ page, isMobile }) => {
  const view = panes(page, isMobile)
  await startButton(page).click()
  await expect(page.getByText('Listening', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Discard this recording' }).click()
  await expect(startButton(page)).toBeVisible()
  await expect(page.getByText('Your text will appear here.')).toBeVisible()
  await expect(await view.said()).not.toContainText('so I think')
})

test('a blocked microphone is explained', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('Permission denied', 'NotAllowedError'))
  })
  await page.reload()
  await startButton(page).click()
  await expect(page.getByRole('alert')).toHaveText(
    'Microphone access was blocked. Allow it in your browser settings to dictate.',
  )
  await expect(startButton(page)).toBeVisible()
})

test('the text so far is kept when the connection drops', async ({ page, isMobile }) => {
  // Keep a handle on the page's sockets, so the test can cut the connection mid-recording.
  await page.addInitScript(() => {
    const sockets: WebSocket[] = []
    const Native = window.WebSocket
    window.WebSocket = class extends Native {
      constructor(...args: ConstructorParameters<typeof WebSocket>) {
        super(...args)
        sockets.push(this)
      }
    }
    Object.assign(window, { __sockets: sockets })
  })
  await page.reload()
  const view = panes(page, isMobile)
  await startButton(page).click()
  await expect(await view.said()).toContainText('so I think the main', { timeout: 20_000 })

  await page.evaluate(() => {
    for (const socket of (window as unknown as { __sockets: WebSocket[] }).__sockets) socket.close()
  })
  await expect(page.getByRole('alert')).toHaveText(
    'The connection was lost. Your text so far is shown.',
  )
  await expect(startButton(page)).toBeVisible()
  await expect(await view.said()).toContainText('so I think the main')
})

/** One recording that runs until the first sentence is edited, then stops. */
async function recordFirstSentence(page: Page, isMobile: boolean) {
  const view = panes(page, isMobile)
  await startButton(page).click()
  await expect(await view.edited()).toContainText(FIRST_SENTENCE_EDITED, { timeout: 20_000 })
  await stopButton(page).click()
  await expect(startButton(page)).toBeVisible({ timeout: 20_000 })
}
