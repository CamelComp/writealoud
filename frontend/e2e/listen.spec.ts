import { expect, test, type Page } from '@playwright/test'

// Read-aloud on the writing screen. The browser's voice is replaced by a silent one that finishes
// a sentence only when the test says so: machines differ in the voices they have, and CI has none.

// 1× on the screen is 0.85 of the voice's own speed (NORMAL_RATE in features/listen/speech.ts).
const NORMAL_RATE = 0.85
const FIRST_SENTENCE = 'So I think the main point is that students they need more time to write.'

interface FakeVoice {
  spoken: { text: string; rate: number; lang: string }[]
  finish: () => void
  fail: () => void
}
type VoiceWindow = Window & { __voice: FakeVoice }

test.beforeEach(async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    let current: SpeechSynthesisUtterance | null = null
    const voice: FakeVoice = {
      spoken: [],
      finish: () => {
        const done = current
        current = null
        done?.onend?.({} as SpeechSynthesisEvent)
      },
      fail: () => current?.onerror?.({ error: 'synthesis-failed' } as SpeechSynthesisErrorEvent),
    }
    Object.assign(window, { __voice: voice })
    Object.defineProperty(window, 'speechSynthesis', {
      value: {
        getVoices: () => [],
        speak: (utterance: SpeechSynthesisUtterance) => {
          current = utterance
          const { text, rate, lang } = utterance
          voice.spoken.push({ text, rate, lang })
          utterance.onstart?.({} as SpeechSynthesisEvent)
        },
        cancel: () => {
          current = null
        },
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Start dictating' }).click()
  if (isMobile) await page.getByRole('tab', { name: /^edited/i }).click()
  await expect(page.locator('#pane-edited')).toContainText(FIRST_SENTENCE, { timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Listen', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Stop dictating' }).click()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible({
    timeout: 20_000,
  })
})

const spoken = (page: Page) =>
  page.evaluate(() => (window as unknown as VoiceWindow).__voice.spoken)
const mark = (page: Page) => page.locator('#pane-edited mark')

test('listen, pause, change the speed, and stop', async ({ page }) => {
  await page.getByRole('button', { name: 'Listen', exact: true }).click()
  await expect(page.getByText('Reading aloud')).toBeVisible()
  await expect(mark(page)).toHaveText(FIRST_SENTENCE)
  await expect
    .poll(() => spoken(page))
    .toEqual([{ text: FIRST_SENTENCE, rate: expect.closeTo(NORMAL_RATE, 3), lang: 'en-US' }])

  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByText('Paused')).toBeVisible()
  await page.getByRole('combobox', { name: 'Speed' }).selectOption('1.5')
  await page.getByRole('button', { name: 'Resume' }).click()
  // The sentence starts again, at the new speed.
  await expect
    .poll(async () => (await spoken(page)).at(-1))
    .toEqual({ text: FIRST_SENTENCE, rate: expect.closeTo(1.5 * NORMAL_RATE, 3), lang: 'en-US' })

  await page.getByRole('button', { name: 'Stop reading' }).click()
  await expect(mark(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Listen', exact: true })).toBeFocused()
})

test('a new recording stops the reading', async ({ page }) => {
  await page.getByRole('button', { name: 'Listen', exact: true }).click()
  await expect(mark(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Start dictating' }).click()
  await expect(page.getByText('Reading aloud')).toHaveCount(0)
  await expect(mark(page)).toHaveCount(0)
})

test('a voice failure is explained', async ({ page }) => {
  await page.getByRole('button', { name: 'Listen', exact: true }).click()
  await expect.poll(async () => (await spoken(page)).length).toBe(1)
  await page.evaluate(() => (window as unknown as VoiceWindow).__voice.fail())
  await expect(page.getByRole('alert')).toContainText('could not read the text aloud')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
})
