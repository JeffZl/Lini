import { expect, test } from '@playwright/test'
import { collectProblems, inspect, openWith } from './helpers'
import { cause, clock, machine, putSave, resume, savedAfter } from './runs'

/** What the last four factories add: inspection, batches, stations, and joining branches. */

const problemIn = {
  food: { machineId: 'oven', faultId: 'ovenTooHot' },
  garment: { machineId: 'sewing', faultId: 'needleBreaks' },
  furniture: { machineId: 'driller', faultId: 'drillBreaks' },
  electronics: { machineId: 'tester', faultId: 'testerDown' },
} as const

test('the start page offers all six factories', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button', { name: /^Mulai pabrik/ })).toHaveCount(6)
})

test('a missing operator slows the sewing line until a replacement comes', async ({ page }) => {
  test.setTimeout(90_000)
  // A fixed run, because in a random one another needle may break meanwhile.
  await putSave(page, savedAfter(60, undefined, 'garment'))
  await resume(page)
  await page.getByRole('button', { name: 'Lanjutkan' }).click()
  await cause(page, 'Operator tidak ada')
  await expect(page.getByText('Jahit: 1 dari 12 stasiun berhenti')).toBeVisible()
  await page.getByRole('button', { name: /^Jahit 11/ }).click()
  await expect(page.getByText('11 dari 12', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Panggil pengganti' }).click()
  await expect(page.getByText('Stasiun sedang ditangani.')).toBeVisible()
  await expect(page.getByText('12 dari 12', { exact: true })).toBeVisible({ timeout: 45_000 })
})

test('one broken branch makes the other one wait', async ({ page }) => {
  await putSave(page, savedAfter(6300, 3600, 'furniture', 5, problemIn.furniture))
  await resume(page)
  await expect(machine(page, 'Bor')).toHaveAccessibleName(/Gangguan/)
  await expect(machine(page, 'Perakitan')).toHaveAccessibleName(/Menunggu/)
  await expect(machine(page, 'Cat')).toHaveAccessibleName(/Tertahan/)
  await expect(page.getByText('Mesin berhenti: 7. Penyebab: Bor')).toBeVisible()
})

const looks = [
  ['food', 'id', 'dark'],
  ['garment', 'en', 'light'],
  ['furniture', 'zh', 'dark'],
  ['furniture', 'id', 'light'],
  ['electronics', 'en', 'dark'],
] as const

for (const [factoryId, language, theme] of looks) {
  test(`${factoryId} is readable in ${language}, ${theme}`, async ({ page, hasTouch }) => {
    const problems = collectProblems(page)
    await putSave(page, savedAfter(6300, 3600, factoryId, 5, problemIn[factoryId]))
    await openWith(page, '/', language, theme)
    await resume(page, language)
    await expect(clock(page)).toBeVisible()
    await inspect(page, hasTouch)
    for (const path of ['/alarms', '/orders', '/quality', '/maintenance', '/reports']) {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      await inspect(page, hasTouch)
    }
    expect(problems).toEqual([])
  })
}
