import { expect, test, type Page } from '@playwright/test'
import { collectProblems, inspect, languages, openWith, themes } from './helpers'
import { clock, machine, putSave, resume } from './runs'
import { saveVersion, type SavedRun } from '@/storage/savedRun'
import { challenges } from '@/templates/challenges'
import { step } from '@/worker/session'
import { begin } from '../tests/player'

const [rush] = challenges
if (!rush) throw new Error('no challenge')

/** A challenge that has been going for some minutes, without a single repair. */
function savedChallenge(minutes: number): SavedRun {
  if (!rush) throw new Error('no challenge')
  const session = begin(rush)
  step(session, minutes * 60)
  const { run, monitor, actions, speed, paused, role, challenge } = session
  return {
    version: saveVersion,
    factoryId: rush.factoryId,
    savedAt: 1,
    ...{ run, monitor, actions, speed, paused, role, challenge },
  }
}
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

test('a challenge starts, brings its own problems, and survives a reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Pilih tantangan' }).click()
  await expect(page.getByText('Belum pernah dicoba')).toHaveCount(challenges.length)
  await page.getByRole('button', { name: 'Mulai tantangan Pesanan mendesak' }).click()
  await expect(clock(page)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tantangan: Pesanan mendesak' })).toBeVisible()
  await expect(page.getByTestId('challenge-progress')).toContainText('Sudah jadi: 0 dari 600')

  if (isPhone(page)) await page.getByRole('button', { name: 'Buat masalah' }).click()
  await expect(page.getByText(/masalah datang sendiri dan sama/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pisau macet' })).toHaveCount(0)

  await page.goto('/orders')
  await expect(page.getByText('Tantangan: Pesanan mendesak')).toBeVisible()
})

test('the end of the shift pauses the factory and shows the score', async ({ page }) => {
  await putSave(page, savedChallenge(8 * 60 - 3))
  await resume(page)
  const title = page.getByRole('heading', { name: 'Belum berhasil: Pesanan mendesak' })
  await expect(title).toBeVisible({ timeout: 10_000 })
  await expect(clock(page)).toHaveText(/15[.:]00/)
  await expect(page.getByTestId('challenge-score')).toHaveText(/^Nilai: \d+ dari 100$/)
  await expect(page.getByRole('button', { name: 'Lanjutkan' })).toBeVisible()

  await page.getByRole('link', { name: 'Tantangan lain' }).click()
  await expect(page.getByText(/^Nilai terbaik: \d+ dari 100$/)).toBeVisible()
  await expect(page.getByText('Belum pernah dicoba')).toHaveCount(challenges.length - 1)
  await expect(page.getByText('Run Kantong plastik yang tersimpan akan diganti.')).toBeVisible()
  await page.getByRole('button', { name: 'Mulai tantangan Pesanan mendesak' }).click()
  await expect(page.getByRole('heading', { name: 'Tantangan: Pesanan mendesak' })).toBeVisible()
})

for (const language of languages) {
  for (const theme of themes) {
    test(`challenges are readable in ${language}, ${theme}`, async ({ page, hasTouch }) => {
      const problems = collectProblems(page)
      await openWith(page, '/challenges', language, theme)
      await inspect(page, hasTouch)
      for (const minutes of [100, 8 * 60]) {
        await putSave(page, { ...savedChallenge(minutes), paused: true }, language)
        await resume(page, language)
        await inspect(page, hasTouch)
      }
      expect(problems).toEqual([])
    })
  }
}

test('TV mode fills the screen, has no controls, and lets you out', async ({ page }) => {
  await putSave(page, { ...savedChallenge(100), paused: true })
  await resume(page)
  await page.getByRole('button', { name: 'Mode TV' }).click()
  await expect(page).toHaveURL('/tv')
  await expect(page.locator('h1')).toHaveText('Kantong plastik')
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('button')).toHaveCount(1)
  await expect(page.getByText('Dijeda', { exact: true })).toBeVisible()
  await expect(machine(page, 'Ekstruder')).toHaveCount(0)
  await page.getByRole('button', { name: 'Keluar dari mode TV' }).click()
  await expect(page).toHaveURL('/floor')
  await expect(machine(page, 'Ekstruder')).toBeVisible()

  await page.goto('/tv')
  await expect(page.locator('h1')).toHaveText('Kantong plastik')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/floor')
})

test('TV mode enlarges everything to fit a wall display', async ({ page }, { project }) => {
  test.skip(project.name !== 'desktop', 'needs a large screen')
  await putSave(page, savedChallenge(100))
  await resume(page)
  await page.goto('/tv')
  for (const [width, height] of [
    [1920, 1080],
    [3840, 2160],
    [1280, 1024],
  ] as const) {
    await page.setViewportSize({ width, height })
    const content = page.getByTestId('tv')
    await expect
      .poll(async () => {
        const box = await content.boundingBox()
        if (!box) return false
        const inside = box.x >= -1 && box.y >= -1
        const fits = box.x + box.width <= width + 1 && box.y + box.height <= height + 1
        // It touches the edges in one direction.
        return inside && fits && (box.width > width - 4 || box.height > height - 4)
      })
      .toBe(true)
  }
})

for (const language of languages) {
  for (const theme of themes) {
    test(`TV mode is readable in ${language}, ${theme}`, async ({ page, hasTouch }) => {
      await putSave(page, { ...savedChallenge(100), paused: true }, 'id')
      await resume(page)
      await openWith(page, '/tv', language, theme)
      await inspect(page, hasTouch)
    })
  }
}
