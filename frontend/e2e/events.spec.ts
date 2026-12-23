import { expect, test } from '@playwright/test'
import { CORS, enterAs } from './supabase.js'

test('what a person does on the writing screen is sent, without the text', async ({ page }) => {
  const sent: { type: string; payload: object }[] = []
  await page.route(/127\.0\.0\.1:\d+\/events$/, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    const body = request.postData() ?? ''
    expect(body.toLowerCase()).not.toContain('main point')
    sent.push(...(JSON.parse(body) as { events: typeof sent }).events)
    return route.fulfill({ headers: CORS, json: { recorded: 1 } })
  })
  await enterAs(page, 'participant')
  await page.getByRole('radio', { name: 'Minimal' }).check({ force: true })
  await page.getByRole('button', { name: 'Start dictating' }).click()
  await expect(page.locator('#pane-edited')).toContainText('main point', { timeout: 20_000 })
  await page.getByRole('button', { name: 'Stop dictating' }).click()
  await expect(page.getByRole('button', { name: 'Start dictating' })).toBeVisible({
    timeout: 20_000,
  })
  await expect(page.getByRole('radio', { name: 'Maximum' })).toBeEnabled()
  await page.getByRole('radio', { name: 'Maximum' }).check({ force: true })
  await page.getByRole('radio', { name: 'Minimal' }).check({ force: true })
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page
    .getByRole('alertdialog', { name: 'Clear all the text?' })
    .getByRole('button', { name: 'Clear', exact: true })
    .click()
  await page.getByRole('button', { name: 'Undo clear' }).click()

  await expect
    .poll(() => sent.map(({ type, payload }) => [type, payload]), { timeout: 15_000 })
    .toEqual([
      ['level_chosen', { level: 1 }],
      ['level_chosen', { level: 3 }],
      ['level_viewed', { level: 1 }],
      ['clear', {}],
      ['undo', { change: 'clear' }],
    ])
})
