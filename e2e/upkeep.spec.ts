import { expect, test, type Page } from '@playwright/test'
import { collectProblems, inspect, languages, openWith, themes } from './helpers'
import { putSave, resume, savedAfter, switchRole } from './runs'

/** Quality and maintenance. The machines are paused in a save, so most tests go on first. */

const running = (seconds: number, jamAt?: number) => ({
  ...savedAfter(seconds, jamAt),
  paused: false,
  speed: 1 as const,
})
const ready = (page: Page) =>
  expect(page.getByRole('heading', { name: 'Penyebab ditolak' })).toBeVisible({ timeout: 20_000 })

test('quality shows rejects by reason, machine and hour', async ({ page }) => {
  await putSave(page, savedAfter(4 * 3600))
  await resume(page)
  await page.goto('/quality')
  await ready(page)
  await expect(page.getByRole('region', { name: 'Tingkat ditolak per jam' })).toContainText('07.00')
  const machines = page.getByRole('region', { name: 'Ditolak per mesin' })
  await expect(machines.getByRole('row')).toHaveCount(5)
  await expect(page.getByRole('listitem').filter({ hasText: 'Film gosong' })).toContainText(
    'Ekstruder',
  )
  await expect(page.getByText('100% kumulatif')).toBeVisible()
  await page.getByRole('button', { name: 'Minggu' }).click()
  await expect(page.getByRole('region', { name: 'Tingkat ditolak per hari' })).toBeVisible()
})

test('an operator records rejects, which leave the buffer', async ({ page }) => {
  await putSave(page, running(4 * 3600))
  await resume(page)
  await page.goto('/quality')
  await page.getByRole('button', { name: 'Catat produk ditolak' }).click()
  await page.getByRole('combobox', { name: 'Mesin' }).selectOption('Potong dan segel')
  await page.getByRole('combobox', { name: 'Yang salah' }).selectOption('Potongan miring')
  const amount = page.getByLabel('Jumlah (lembar)')
  await amount.fill('900000')
  await page.getByRole('button', { name: 'Simpan catatan' }).click()
  await expect(page.getByRole('alert')).toContainText('tidak berisi sebanyak itu')
  await amount.fill('20')
  await page.getByRole('button', { name: 'Simpan catatan' }).click()
  await expect(amount).toBeHidden()
  await page.goto('/floor')
  await expect(page.getByText('Potong dan segel: 20 lembar ditolak, Potongan miring')).toBeVisible()

  await switchRole(page, 'Manajer')
  await page.goto('/quality')
  await expect(page.getByText(/yang bisa mencatat produk ditolak/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Catat produk ditolak' })).toHaveCount(0)
})

test('a technician repairs a broken machine from the maintenance page', async ({ page }) => {
  await putSave(page, running(1500, 600))
  await resume(page)
  await page.goto('/maintenance')
  await expect(page.getByRole('heading', { name: 'Potong dan segel berhenti' })).toBeVisible()
  await page.getByRole('button', { name: 'Perbaiki mesin Potong dan segel' }).click()
  await expect(page.getByText(/Sedang diperbaiki, selesai sekitar/)).toBeVisible()
})

test('preventive work stops the machine, and gets its reason by itself', async ({ page }) => {
  await putSave(page, running(1500))
  await resume(page)
  await page.goto('/maintenance')
  const reliability = page.getByRole('region', { name: 'Keandalan mesin' })
  await expect(reliability.getByRole('row')).toHaveCount(5, { timeout: 20_000 })
  await expect(reliability).toContainText('MTBF')

  await switchRole(page, 'Operator')
  await expect(page.getByText(/Hanya Teknisi yang bisa memperbaiki dan merawat/)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Lakukan perawatan/ })).toHaveCount(0)
  await switchRole(page, 'Teknisi')
  await page.getByRole('button', { name: 'Lakukan perawatan Cetak' }).click()
  await expect(page.getByText(/Sedang dirawat, selesai sekitar/)).toBeVisible()

  await page.goto('/floor')
  await expect(page.getByRole('status').filter({ hasText: 'Perawatan di Cetak' })).toBeVisible()
  await page.getByRole('button', { name: '60x' }).click()
  await page.goto('/downtime')
  await expect(page.getByRole('main').getByText('Perawatan', { exact: true }).first()).toBeVisible({
    timeout: 10_000,
  })
  await expect(page.getByRole('heading', { name: 'Belum ada alasan: 0' })).toBeVisible()
})

for (const language of languages) {
  for (const theme of themes) {
    test(`quality and maintenance are readable in ${language}, ${theme}`, async ({
      page,
      hasTouch,
    }) => {
      const problems = collectProblems(page)
      await putSave(page, savedAfter(6.5 * 3600, 6 * 3600))
      await openWith(page, '/', language, theme)
      await resume(page, language)
      await page.goto('/quality')
      await expect(page.locator('table').first()).toBeVisible({ timeout: 20_000 })
      await page.locator('main button').first().click()
      await inspect(page, hasTouch)
      await page.goto('/quality?period=week')
      await expect(page.locator('table').first()).toBeVisible()
      await inspect(page, hasTouch)
      await page.goto('/maintenance')
      await expect(page.locator('table').first()).toBeVisible()
      await inspect(page, hasTouch)
      expect(problems).toEqual([])
    })
  }
}
