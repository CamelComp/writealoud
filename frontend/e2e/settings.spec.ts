import { expect, test } from '@playwright/test'
import { me, openProfile, signIn, supabase } from './supabase.js'

test('without accounts, the profile panel holds the test services', async ({ page }) => {
  await page.goto('/')
  await openProfile(page)
  await expect(page.getByRole('status').filter({ hasText: 'Server online' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: /speech recognition/i })).toHaveValue('fake')
})

test('the site language is saved in the browser', async ({ page }) => {
  await page.goto('/')
  await openProfile(page)
  await page.getByRole('combobox', { name: 'Site language' }).selectOption('pt')
  await expect(page.getByRole('heading', { name: 'Perfil' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')

  await page.reload()
  await expect(page.getByRole('button', { name: /ditar/i }).first()).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR')
})

test('the header has a menu only for who is signed in, and the panel the language for all', async ({
  page,
}) => {
  await supabase(page)
  await me(page, 'participant')
  await page.goto('/')
  const menu = page.getByRole('navigation', { name: 'Main' })
  await expect(menu.getByRole('link')).toHaveCount(0)
  await openProfile(page)
  const panel = page.getByRole('dialog')
  await panel.getByRole('combobox', { name: 'Site language' }).selectOption('fr')
  await expect(panel.getByRole('combobox', { name: 'Langue du site' })).toHaveValue('fr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')

  await panel.getByRole('combobox').first().selectOption('en')
  await page.reload()
  await signIn(page)
  await expect(menu.getByRole('link')).toHaveText(['Write', 'Documents'])
  await openProfile(page)
  await expect(panel.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await expect(panel.getByRole('combobox', { name: 'Site language' })).toHaveValue('en')
})

test('?lang= opens the site in that language', async ({ page }) => {
  await page.goto('/?lang=fr')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(page.getByRole('button', { name: 'Profil' })).toBeVisible()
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
