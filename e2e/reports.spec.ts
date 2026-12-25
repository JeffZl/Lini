import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { collectProblems, inspect, languages, openWith, themes } from './helpers'
import { cause, clock, machine, putSave, resume, savedAfter, start } from './runs'

const day = 24 * 3600
const figures = (page: Page) => page.getByRole('region', { name: 'Ringkasan' })
const ready = (page: Page) => expect(figures(page)).toBeVisible({ timeout: 20_000 })

/** Changes the target of every stored past shift. False when nothing is stored yet. */
const changeTargets = (page: Page, target: number) =>
  page.evaluate(
    (value) =>
      new Promise<boolean>((resolve) => {
        const opening = indexedDB.open('lini')
        opening.onsuccess = () => {
          const change = opening.result.transaction('past', 'readwrite')
          const store = change.objectStore('past')
          const reading = store.get('plastic')
          let found = false
          reading.onsuccess = () => {
            const past = reading.result as { shifts: { target: number }[] } | undefined
            if (!past) return
            found = true
            for (const shift of past.shifts) shift.target = value
            store.put(past, 'plastic')
          }
          change.oncomplete = () => {
            opening.result.close()
            resolve(found)
          }
        }
      }),
    target,
  )

/** A jam ten minutes into the shift, a quarter of an hour ago. */
const jammed = (factoryId?: string) => savedAfter(1500, 600, factoryId)

test('an OEE number shows how it was worked out', async ({ page }) => {
  await putSave(page, jammed())
  await resume(page)
  await page.getByRole('button', { name: /OEE Sif ini, lihat perhitungannya/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'OEE: Sif ini' })).toBeVisible()
  await expect(dialog).toContainText(/berjalan ÷ .* terencana/)
  await expect(dialog).toContainText(/rol × 60 detik per unit/)
  // The four numbers fit together, within rounding.
  const shares = (await dialog.locator('section > p').allTextContents()).map(
    (text) => Number(text.replace('%', '').replace(',', '.')) / 100,
  )
  expect(shares).toHaveLength(4)
  const [availability = 0, performance = 0, quality = 0, oee = 0] = shares
  expect(Math.abs(availability * performance * quality - oee)).toBeLessThan(0.002)
  await dialog.getByRole('button', { name: 'Tutup' }).click()
  await expect(dialog).toBeHidden()
})

test('reports cover the weeks before the run, and lead from a week to a shift', async ({
  page,
}) => {
  await putSave(page, jammed())
  await resume(page)
  await page.goto('/reports')
  await ready(page)
  // The run starts on Monday 5 January 2026.
  const title = page.locator('main h2').first()
  await expect(title).toHaveText(/5.*11 Jan 2026/)
  await expect(page.getByText('Belum selesai, jadi angkanya masih berubah.')).toBeVisible()

  const back = page.getByRole('button', { name: 'Minggu sebelumnya', exact: true })
  for (let week = 0; week < 8; week++) await back.click()
  await expect(title).toHaveText(/10.*16 Nov 2025/)
  await expect(back).toBeDisabled()
  await expect(page.getByText('Belum selesai')).toHaveCount(0)

  await page.getByRole('button', { name: 'Rab, 12 Nov' }).click()
  await expect(title).toHaveText('Rab, 12 Nov 2025')
  await page.getByRole('button', { name: 'Sif', exact: true }).click()
  await expect(title).toHaveText(/12 Nov 2025, sif pagi/)
  await page.getByRole('button', { name: 'Ke yang terbaru' }).click()
  await expect(title).toHaveText(/5 Jan 2026, sif pagi/)
  await expect(page.getByRole('heading', { name: 'Pita status' })).toBeVisible()
})

test('past data is made only once', async ({ page }) => {
  await putSave(page, jammed())
  await resume(page)
  await page.goto('/reports?period=week&at=' + String(Date.UTC(2025, 11, 10) / 1000))
  await ready(page)
  await expect(figures(page)).toContainText('21.000')
  // Leaves a mark in what was stored, which would vanish if it were made again.
  await expect.poll(() => changeTargets(page, 1000)).toBe(true)
  await page.reload()
  await ready(page)
  await expect(figures(page)).toContainText('14.000')
})

test('the factory keeps running while past data is made', async ({ page }) => {
  await start(page)
  await page.goto('/reports')
  await ready(page)
  const value = page
    .getByRole('region', { name: /per hari/ })
    .getByRole('row')
    .last()
  const before = await value.innerText()
  await expect.poll(() => value.innerText()).not.toBe(before)
})

test('a report can be saved as PDF and CSV', async ({ page }) => {
  const at = Date.UTC(2025, 11, 10, 7) / 1000
  await putSave(page, jammed())
  await openWith(page, '/', 'id', 'light')
  await resume(page)
  await page.goto(`/reports?period=shift&at=${at}`)
  await ready(page)

  const pdf = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Unduh PDF' }).click()
  const file = await pdf
  expect(file.suggestedFilename()).toBe('lini-plastic-shift-2025-12-10-0700.pdf')
  expect((await readFile(await file.path())).subarray(0, 5).toString()).toBe('%PDF-')

  const csv = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Unduh CSV Mesin' }).click()
  const table = (await readFile(await (await csv).path(), 'utf8')).trim().split('\r\n')
  expect(table).toHaveLength(5)
  expect(table[0]).toContain('Mesin;Berjalan (menit);')
})

test('a Chinese PDF brings its own font', async ({ page }) => {
  await putSave(page, jammed())
  await openWith(page, '/', 'zh', 'light')
  await resume(page, 'zh')
  await page.goto('/reports?period=shift')
  await expect(page.getByRole('region', { name: '概要' })).toBeVisible({ timeout: 20_000 })
  const pdf = page.waitForEvent('download')
  await page.getByRole('button', { name: '下载 PDF' }).click()
  // The letters that are used, not the whole font of 2.5 MB.
  const { length } = await readFile(await (await pdf).path())
  expect(length).toBeGreaterThan(40_000)
  expect(length).toBeLessThan(1_000_000)
})

test('reports still work when the past data fails', async ({ page }) => {
  // Workers started by a worker cannot be blocked from here, so it is sent to a wrong address.
  await page.route(/\/worker-[^/]*\.js$/, async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replaceAll('pastWorker-', 'missing-')
    expect(body).toContain('missing-')
    await route.fulfill({ response, body })
  })
  await putSave(page, jammed())
  await resume(page)
  await page.goto('/reports')
  await expect(page.getByText('Data 8 minggu terakhir gagal dibuat')).toBeVisible()
  await expect(figures(page)).toBeVisible()
})

test('bottled drinks runs on the same pages', async ({ page }) => {
  test.setTimeout(60_000)
  await start(page, 'Minuman botol')
  await expect(page.locator('h1')).toHaveText('Minuman botol')
  await cause(page, 'Botol macet')
  await expect(machine(page, 'Pengisi')).toHaveAttribute('data-state', 'down')
  await expect(machine(page, 'Penutup botol')).toHaveAttribute('data-state', 'starved', {
    timeout: 15_000,
  })
  await expect(machine(page, 'Pencuci')).toHaveAttribute('data-state', 'blocked', {
    timeout: 15_000,
  })
  // Five machines and long units must still fit in their boxes.
  const outside = await page.locator('svg [role=button]').evaluateAll((nodes) =>
    nodes.flatMap((node) => {
      const box = node.querySelectorAll('rect')[1]?.getBoundingClientRect()
      return [...node.querySelectorAll('text')]
        .filter((text) => !box || text.getBoundingClientRect().right > box.right + 1)
        .map((text) => text.textContent)
    }),
  )
  expect(outside).toEqual([])
  await page.goto('/alarms')
  await expect(page.getByRole('heading', { name: 'Pengisi berhenti' })).toBeVisible()
  await page.goto('/downtime')
  await expect(page.getByRole('combobox', { name: 'Alasan henti Pengisi' })).toBeVisible()
  await page.goto('/orders')
  await expect(page.getByText(/dari 3\.200 karton bagus/)).toBeVisible()
  await page.goto('/reports')
  await ready(page)
  await expect(figures(page)).toContainText('Hasil bagus (karton)')
})

for (const language of languages) {
  for (const theme of themes) {
    test(`reports are readable in ${language}, ${theme}`, async ({ page, hasTouch }) => {
      const problems = collectProblems(page)
      await putSave(page, jammed('drinks'))
      await openWith(page, '/', language, theme)
      await resume(page, language)
      await expect(clock(page)).toBeVisible()
      await inspect(page, hasTouch)
      const at = Date.UTC(2026, 0, 5) / 1000
      for (const query of [
        'period=shift',
        'period=day',
        'period=week',
        `period=week&at=${at - day}`,
      ]) {
        await page.goto(`/reports?${query}`)
        await expect(page.locator('table').first()).toBeVisible({ timeout: 20_000 })
        await inspect(page, hasTouch)
      }
      expect(problems).toEqual([])
    })
  }
}
