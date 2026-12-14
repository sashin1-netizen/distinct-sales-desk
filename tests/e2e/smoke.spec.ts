import { test, expect } from '@playwright/test'

async function login(page: any) {
  await page.goto('/')
  await page.waitForTimeout(1000)
  if (await page.locator('input[placeholder="Username"]').count()) {
    await page.fill('input[placeholder="Username"]', 'sashin')
    await page.fill('input[placeholder="Password"]', 'Sashin')
    await page.click('button:has-text("Sign in")')
    await page.waitForTimeout(2000)
  }
}

test('login with valid account', async ({ page }) => {
  await page.goto('/')
  await page.fill('input[placeholder="Username"]', 'sashin')
  await page.fill('input[placeholder="Password"]', 'Sashin')
  await page.click('button:has-text("Sign in")')
  await page.waitForTimeout(2000)
  await expect(page.locator('text=Distinct Sales Desk').first()).toBeVisible()
})

test('open dashboard', async ({ page }) => {
  await login(page)
  await page.goto('/')
  await page.waitForTimeout(2000)
  await expect(page.locator('text=NEXT CALL').first()).toBeVisible()
})

test('open calling page', async ({ page }) => {
  await login(page)
  await page.goto('/calling')
  await page.waitForTimeout(2000)
  await expect(page.locator('text=Calling').first()).toBeVisible()
})

test('next call page loads', async ({ page }) => {
  await login(page)
  await page.goto('/calling/next')
  await page.waitForTimeout(4000)
  const content = await page.content()
  expect(content.includes('NO CALL-READY') || content.includes('Prospect') || content.includes('Next Call')).toBeTruthy()
})

test('teleprompter toggle opens', async ({ page }) => {
  await login(page)
  await page.goto('/calling')
  await page.waitForTimeout(2000)
  const tp = page.locator('button:has-text("Teleprompter")')
  if (await tp.count()) {
    await tp.click()
    await page.waitForTimeout(1000)
    await expect(page.locator('text=TELEPROMPTER').first()).toBeVisible()
  }
})

test('research page loads', async ({ page }) => {
  await login(page)
  await page.goto('/research')
  await page.waitForTimeout(2000)
  await expect(page.locator('text=Prospect Research').first()).toBeVisible()
})

test('mobile menu opens on narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page)
  await page.goto('/')
  await page.waitForTimeout(1000)
  const menu = page.locator('button[aria-label="Open menu"]')
  await menu.click()
  await page.waitForTimeout(500)
  await expect(page.locator('text=CRM').first()).toBeVisible()
})
