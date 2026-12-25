import { expect, test } from '@playwright/test'
import { collectProblems, inspect, languages, openWith, themes } from './helpers'
import { clock, machine, putSave, resume, savedAfter, switchRole } from './runs'

/** A jam ten minutes into the shift, a quarter of an hour ago. */
const jammed = () => savedAfter(1500, 600)

test('one breakdown gives one alarm with the affected machines under it', async ({ page }) => {
  await putSave(page, jammed())
  await resume(page)
  await page.getByRole('link', { name: 'Alarm aktif: 1' }).click()

  await expect(page.locator('h1')).toHaveText('Alarm')
  await expect(page.getByRole('heading', { name: 'Potong dan segel berhenti' })).toBeVisible()
  await expect(page.getByText('Ikut berhenti: Cetak, Pengemasan')).toBeVisible()
  const badge = page.getByRole('navigation').getByText('alarm belum dilihat')
  await expect(badge).toHaveCount(1)

  await page.getByRole('button', { name: 'Tandai sudah dilihat' }).click()
  await expect(page.getByText(/Dilihat 07\.25/)).toBeVisible()
  await expect(badge).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Alarm aktif: 1' })).toBeVisible()

  await page.getByRole('link', { name: 'Buka mesin' }).click()
  await expect(page.getByRole('button', { name: 'Perbaiki mesin' })).toBeVisible()
})

test('each role sees only its own actions', async ({ page }) => {
  await putSave(page, jammed())
  await resume(page)
  const desktop = (page.viewportSize()?.width ?? 0) >= 1024
  const look = async (name: string) => {
    await machine(page, name).click()
    await expect(page.locator('dl')).toBeVisible()
  }
  const close = async (name: string) => {
    if (desktop) await machine(page, name).click()
    else await page.keyboard.press('Escape')
    await expect(page.locator('dl')).toBeHidden()
  }
  const repair = page.getByRole('button', { name: 'Perbaiki mesin' })
  const stop = page.getByRole('button', { name: 'Hentikan mesin' })

  await look('Potong dan segel')
  await expect(repair).toBeVisible()
  await close('Potong dan segel')

  await switchRole(page, 'Operator')
  await look('Potong dan segel')
  await expect(page.getByText(/Hanya Teknisi yang bisa memperbaiki/)).toBeVisible()
  await expect(repair).toHaveCount(0)
  await close('Potong dan segel')
  await look('Ekstruder')
  await expect(stop).toBeVisible()
  await expect(page.getByRole('button', { name: 'Periksa dan perbaiki' })).toHaveCount(0)
  await close('Ekstruder')

  await switchRole(page, 'Manajer')
  await look('Ekstruder')
  await expect(page.getByText(/Hanya Operator atau Teknisi/)).toBeVisible()
  await expect(stop).toHaveCount(0)
  await close('Ekstruder')

  await page.goto('/downtime')
  await expect(page.getByText(/Hanya Operator atau Teknisi yang bisa memilih alasan/)).toBeVisible()
  await expect(page.getByRole('combobox')).toHaveCount(0)
  await page.goto('/orders')
  await expect(page.getByRole('button', { name: 'Tambah pesanan' })).toBeVisible()
  await switchRole(page, 'Teknisi')
  await expect(page.getByRole('button', { name: 'Tambah pesanan' })).toHaveCount(0)
})

test('a reason explains a stop, and is still there after a reload', async ({ page }) => {
  await putSave(page, jammed())
  await resume(page)
  await page.goto('/downtime')
  await expect(page.getByRole('heading', { name: 'Belum ada alasan: 1' })).toBeVisible()
  const reason = page.getByRole('combobox', { name: 'Alasan henti Potong dan segel' })
  // Its own faults and the general reasons, but not those of other machines.
  await expect(reason.locator('option')).toHaveText([
    'Pilih alasan',
    'Segel kurang panas',
    'Pisau macet',
    'Listrik padam',
    'Bahan terlambat',
    'Operator tidak ada',
    'Pembersihan',
    'Lainnya',
  ])
  await reason.selectOption('Pisau macet')
  await expect(page.getByRole('heading', { name: 'Belum ada alasan: 0' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'kumulatif 100%' })).toContainText(
    'Pisau macet',
  )
  await page.reload()
  await expect(reason).toHaveValue('bladeJam')
})

test('a manager plans orders and the target', async ({ page }) => {
  await putSave(page, savedAfter(1500))
  await resume(page)
  await page.goto('/orders')
  await switchRole(page, 'Manajer')
  const queue = page.locator('ol > li')
  await expect(queue).toHaveCount(4)

  await page.getByRole('button', { name: 'Tambah pesanan' }).click()
  await page.getByRole('combobox', { name: 'Produk' }).selectOption('Kantong logo toko')
  await page.getByLabel('Jumlah (pak)').fill('250')
  await page.getByLabel(/^Mendesak/).check()
  await page.getByRole('button', { name: 'Simpan pesanan' }).click()
  await expect(queue).toHaveCount(5)
  await expect(queue.nth(1)).toContainText('250 pak')
  await expect(queue.nth(1)).toContainText('Mendesak')

  await queue
    .nth(1)
    .getByRole('button', { name: /^Mundurkan/ })
    .click()
  await expect(queue.nth(2)).toContainText('250 pak')
  await queue
    .nth(2)
    .getByRole('button', { name: /^Batalkan/ })
    .click()
  await expect(queue).toHaveCount(4)
  await expect(page.getByText('Dibatalkan')).toBeVisible()

  await page.getByRole('button', { name: 'Ubah target' }).click()
  await page.getByLabel('Target (pak)').fill('1800')
  await page.getByRole('button', { name: 'Simpan target' }).click()
  await expect(page.getByText(/dari 1\.800 pak bagus/)).toBeVisible()
  await page.goto('/floor')
  await expect(page.getByText('dari target 1.800 pak di sif ini')).toBeVisible()
})

test('typed text survives turning the device', async ({ page, viewport }) => {
  await putSave(page, { ...savedAfter(1500), role: 'manager' })
  await resume(page)
  await page.goto('/orders')
  await page.getByRole('button', { name: 'Tambah pesanan' }).click()
  await page.getByLabel('Jumlah (pak)').fill('321')
  if (viewport) await page.setViewportSize({ width: viewport.height, height: viewport.width })
  await expect(page.getByLabel('Jumlah (pak)')).toHaveValue('321')
})

for (const language of languages) {
  for (const theme of themes) {
    test(`alarms, downtime and orders are readable in ${language}, ${theme}`, async ({
      page,
      hasTouch,
    }) => {
      const problems = collectProblems(page)
      // Long enough for a product change, a finished order and a jam.
      const save = savedAfter(6.5 * 3600, 6 * 3600)
      await putSave(page, save)
      await openWith(page, '/', language, theme)
      await resume(page, language)
      for (const path of ['/alarms', '/downtime']) {
        await page.goto(path)
        await expect(page.locator('h2').first()).toBeVisible()
        await inspect(page, hasTouch)
      }
      await putSave(page, { ...save, role: 'manager' }, language)
      await resume(page, language)
      await page.goto('/orders')
      const add = { id: 'Tambah pesanan', en: 'Add order', zh: '添加订单' }[language]
      await page.getByRole('button', { name: add }).click()
      await inspect(page, hasTouch)
      expect(problems).toEqual([])
    })
  }
}

test('the clock and the simulation label both fit in the header', async ({ page }) => {
  await putSave(page, jammed())
  await resume(page)
  const label = await page
    .getByText(/^(Simulasi|Semua mesin di sini.*)$/)
    .filter({ visible: true })
    .first()
    .boundingBox()
  const time = await page.getByRole('banner').getByRole('link').last().boundingBox()
  expect(await clock(page).textContent()).toBeTruthy()
  if (!label || !time) throw new Error('the header is not drawn')
  expect(label.x + label.width).toBeLessThanOrEqual(time.x)
})
