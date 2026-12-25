import { expect, test } from '@playwright/test'

test('follows the browser language, then remembers a choice', async ({ page }) => {
  await page.goto('/floor')
  await expect(page.locator('h1')).toHaveText('Lantai')

  await page.getByRole('button', { name: 'Bahasa' }).click()
  await page.getByRole('menuitemradio', { name: '简体中文' }).click()
  await expect(page.locator('h1')).toHaveText('车间')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans-CN')
  await expect(page).toHaveTitle('车间 | Lini')

  await page.reload()
  await expect(page.locator('h1')).toHaveText('车间')
})

test('switches theme and keeps it after a reload', async ({ page }) => {
  await page.goto('/')
  const html = page.locator('html')
  await expect(html).not.toHaveClass(/dark/)
  await page.getByRole('button', { name: 'Tampilan' }).click()
  await page.getByRole('menuitemradio', { name: 'Gelap' }).click()
  await expect(html).toHaveClass(/dark/)
  await page.reload()
  await expect(html).toHaveClass(/dark/)
})

test('loads the Chinese font only for Chinese', async ({ page }) => {
  const fonts: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('noto-sans-sc')) fonts.push(request.url())
  })
  await page.goto('/floor')
  await page.waitForLoadState('networkidle')
  expect(fonts).toEqual([])

  await page.getByRole('button', { name: 'Bahasa' }).click()
  await page.getByRole('menuitemradio', { name: '简体中文' }).click()
  await expect.poll(() => fonts.length).toBeGreaterThan(0)
})

test('shows the navigation made for this size', async ({ page, viewport }) => {
  await page.goto('/floor')
  const navigation = page.getByRole('navigation')
  await expect(navigation).toHaveCount(1)
  const phone = (viewport?.width ?? 0) < 768
  await expect(navigation.getByRole('link')).toHaveCount(phone ? 5 : 8)
  await expect(navigation.locator('[aria-current=page]')).toHaveText('Lantai')

  await navigation.getByRole('link', { name: 'Alarm' }).click()
  await expect(page.locator('h1')).toHaveText('Alarm')

  if (phone) {
    await navigation.getByRole('link', { name: 'Lainnya' }).click()
    await page.getByRole('link', { name: 'Perawatan' }).click()
    await expect(page.locator('h1')).toHaveText('Perawatan')
  }
})
