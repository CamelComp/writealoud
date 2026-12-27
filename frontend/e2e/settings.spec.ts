import { expect, test } from '@playwright/test'
import { openProfile, signIn, supabase } from './supabase.js'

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

test('signed out, the profile panel offers the language and the header has no menu', async ({
  page,
}) => {
  await supabase(page)
  await page.goto('/')
  const menu = page.getByRole('navigation', { name: 'Main' })
  await expect(menu.getByRole('link')).toHaveCount(0)
  await openProfile(page)
  const panel = page.getByRole('dialog')
  await panel.getByRole('combobox', { name: 'Site language' }).selectOption('fr')
  await expect(panel.getByRole('combobox', { name: 'Langue du site' })).toHaveValue('fr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')

  await panel.getByRole('combobox').selectOption('en')
  await page.reload()
  await signIn(page)
  await expect(menu.getByRole('link', { name: 'Settings' })).toBeVisible()
  await expect(menu.getByRole('link', { name: 'Write' })).toBeVisible()
  await openProfile(page)
  await expect(panel.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await expect(panel.getByRole('combobox')).toHaveCount(0)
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
