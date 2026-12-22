import { expect, test } from '@playwright/test'

test('Settings reaches the backend and lists the fake providers', async ({ page }) => {
  await page.goto('/#settings')
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Server online' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: /speech recognition/i })).toHaveValue('fake')
})

test('the site language is saved in the browser', async ({ page }) => {
  await page.goto('/#settings')
  await page.getByRole('combobox', { name: 'Site language' }).selectOption('pt')
  await expect(page.getByRole('heading', { level: 1, name: 'Configurações' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')

  await page.goto('/#write')
  await page.reload()
  await expect(page.getByRole('button', { name: /ditar/i }).first()).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
})

test('?lang= opens the site in that language', async ({ page }) => {
  await page.goto('/?lang=fr#settings')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByRole('heading', { level: 1, name: 'Paramètres' })).toBeVisible()
})

test('the skip link moves focus to the writing screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard navigation')
  await page.goto('/')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await expect(skip).toBeFocused()
  await skip.press('Enter')
  await expect(page.locator('#write-main')).toBeFocused()
})
