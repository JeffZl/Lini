import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('/dev/ui')
  await expect(page.getByRole('group', { name: 'Peta lini' }).first()).toBeVisible()
})

test('draws the line downwards on phones and across on wider screens', async ({
  page,
  viewport,
}) => {
  const first = await page.getByRole('button', { name: /^Ekstruder: Tertahan/ }).boundingBox()
  const last = await page.getByRole('button', { name: /^Pengemasan: Menunggu/ }).boundingBox()
  if (!first || !last) throw new Error('machines are not drawn')
  if ((viewport?.width ?? 0) < 768) {
    expect(last.y).toBeGreaterThan(first.y + first.height)
    expect(last.x).toBeCloseTo(first.x, 0)
  } else {
    expect(last.x).toBeGreaterThan(first.x + first.width)
    expect(last.y).toBeCloseTo(first.y, 0)
  }
})

test('selecting a stop tells its whole chain', async ({ page }) => {
  await page.getByRole('button', { name: /Ekstruder: terlalu panas/ }).click()
  await expect(page.getByText('Penyebab', { exact: true })).toBeVisible()
  await expect(page.getByText('12 menit kemudian')).toBeVisible()
  await expect(page.getByText('25 menit kemudian')).toBeVisible()
  await expect(page.getByText('31 menit kemudian')).toBeVisible()
})

test('tapping the ribbon selects the nearest stop, tapping again clears it', async ({ page }) => {
  await page.getByRole('button', { name: 'Seluruh sif' }).click()
  const ribbon = page.getByRole('img', { name: /^Pita status/ })
  const row = page.getByRole('button', { name: /Ekstruder: terlalu panas/ })
  const stop = ribbon.locator('[data-state=down]').first()
  await expect(row).toHaveAttribute('aria-expanded', 'false')
  await stop.click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  await stop.click()
  await expect(row).toHaveAttribute('aria-expanded', 'false')
})

test('has a table version of the ribbon', async ({ page }) => {
  await page.getByRole('button', { name: 'Tampilkan sebagai tabel' }).click()
  const jam = page.getByRole('row', { name: /Cetak Tertahan 12\.44/ })
  await expect(jam).toContainText('berlangsung')
  await expect(jam).toContainText('Potong dan segel')
})

test('material moves only while a machine runs and the line is not paused', async ({ page }) => {
  const moving = page.locator('.material-flow')
  await expect(moving).toHaveCount(0)
  await page.getByRole('button', { name: 'Normal' }).click()
  await expect(moving).toHaveCount(6)
  await page.getByRole('button', { name: 'Jeda' }).click()
  await expect(moving).toHaveCount(0)
  await expect(page.getByText('Dijeda')).toBeVisible()
})

test('machines can be selected by keyboard, and rotating keeps the choice', async ({
  page,
  viewport,
}) => {
  const machine = page.getByRole('button', { name: /^Cetak: Tertahan/ })
  await machine.focus()
  await page.keyboard.press('Enter')
  await expect(machine).toHaveAttribute('aria-pressed', 'true')
  if (!viewport) return
  await page.setViewportSize({ width: viewport.height, height: viewport.width })
  await expect(machine).toHaveAttribute('aria-pressed', 'true')
})
