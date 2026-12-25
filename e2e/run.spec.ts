import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { saveVersion, type SavedRun } from '@/storage/savedRun'
import { act, findLine, newSession, step } from '@/worker/session'
import {
  collectProblems,
  expectNoSidewaysScroll,
  languages,
  openWith,
  settle,
  themes,
} from './helpers'

const clock = (page: Page) => page.getByTestId('clock')
const minutes = async (page: Page) => {
  const [hour, minute] = ((await clock(page).textContent()) ?? '').split(/[.:]/).map(Number)
  return (hour ?? NaN) * 60 + (minute ?? NaN)
}
const machine = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}:`) })
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

async function start(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Mulai pabrik' }).click()
  await expect(clock(page)).toBeVisible()
}

async function cause(page: Page, problem: string) {
  if (isPhone(page)) await page.getByRole('button', { name: 'Buat masalah' }).click()
  await page.getByRole('button', { name: problem }).click()
}

/** A plastic run that has been going for a while, as the app would have saved it. */
function savedAfter(seconds: number, jamAt?: number): SavedRun {
  const line = findLine('plastic')
  if (!line) throw new Error('missing factory')
  const session = newSession(line, 5, Date.UTC(2026, 0, 5) / 1000)
  if (jamAt !== undefined) {
    step(session, jamAt)
    act(session, { type: 'causeFault', machineId: 'cutter', faultId: 'bladeJam' })
    step(session, seconds - jamAt)
  } else {
    step(session, seconds)
  }
  const { run, monitor, actions } = session
  return {
    version: saveVersion,
    factoryId: 'plastic',
    savedAt: 1,
    run,
    monitor,
    actions,
    speed: 60,
    paused: true,
  }
}

async function putSave(page: Page, save: unknown) {
  await page.goto('/')
  await expect(page.getByRole('img', { name: 'Contoh pita status selama satu sif' })).toBeVisible()
  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open('lini')
        opening.onerror = () => {
          reject(new Error('no database'))
        }
        opening.onsuccess = () => {
          const change = opening.result.transaction('runs', 'readwrite')
          change.objectStore('runs').put(value, 'plastic')
          change.oncomplete = () => {
            opening.result.close()
            resolve()
          }
        }
      }),
    save,
  )
  await page.reload()
}

test('one click starts a factory, and its clock runs', async ({ page }) => {
  const problems = collectProblems(page)
  await start(page)
  await expect(machine(page, 'Ekstruder')).toHaveAccessibleName(/Berjalan/)
  const before = await minutes(page)
  await expect.poll(() => minutes(page)).toBeGreaterThan(before + 2)
  expect(problems).toEqual([])
})

test('stopping the extruder shows on the floor within a second', async ({ page }) => {
  await start(page)
  await machine(page, 'Ekstruder').click()
  const took = await page.evaluate(async () => {
    const stop = [...document.querySelectorAll('button')].find(
      ({ textContent }) => textContent === 'Hentikan mesin',
    )
    const began = performance.now()
    stop?.click()
    while (!document.querySelector('[role=button][data-state=down]')) {
      if (performance.now() - began > 5000) break
      await new Promise(requestAnimationFrame)
    }
    return performance.now() - began
  })
  expect(took).toBeLessThan(1000)
})

test('a problem that develops slowly is announced at once', async ({ page }) => {
  await start(page)
  await cause(page, 'Terlalu panas')
  await expect(page.getByText('masalah mulai berkembang di Ekstruder (Terlalu panas)')).toBeVisible(
    { timeout: 1000 },
  )
})

test('a jam spreads both ways, names its cause, and can be repaired', async ({ page }) => {
  // A repair takes up to 30 simulated minutes, which is 30 seconds.
  test.setTimeout(90_000)
  // A fixed run, because in a random one another machine may break down by itself.
  await putSave(page, savedAfter(60))
  await page.getByRole('button', { name: 'Lanjutkan' }).click()
  await page.getByRole('button', { name: 'Lanjutkan' }).click()
  await cause(page, 'Pisau macet')
  await expect(machine(page, 'Potong dan segel')).toHaveAccessibleName(/Gangguan/)
  await expect(machine(page, 'Pengemasan')).toHaveAccessibleName(/Menunggu/, { timeout: 15_000 })
  await expect(machine(page, 'Cetak')).toHaveAccessibleName(/Tertahan/, { timeout: 15_000 })
  await expect(page.getByText('Mesin berhenti: 3. Penyebab: Potong dan segel')).toBeVisible()
  await expect(page.getByText('Simulasi', { exact: true }).last()).toBeVisible()

  await machine(page, 'Potong dan segel').click()
  await page.getByRole('button', { name: 'Perbaiki mesin' }).click()
  await expect(page.getByText(/Sedang diperbaiki/)).toBeVisible()
  await expect(page.getByText(/Sedang diperbaiki/)).toBeHidden({ timeout: 45_000 })
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.keyboard.press('Escape')
  await expect(page.getByText('Semua mesin berjalan')).toBeVisible({ timeout: 15_000 })
})

test('pausing stops the clock and says so', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Jeda', exact: true }).click()
  await expect(page.getByText('Dijeda').first()).toBeVisible()
  await expect(page.locator('.material-flow')).toHaveCount(0)
  const at = await clock(page).textContent()
  await page.waitForTimeout(1500)
  await expect(clock(page)).toHaveText(at ?? '')
  await page.getByRole('button', { name: 'Lanjutkan' }).click()
  await expect(clock(page)).not.toHaveText(at ?? '')
})

test('closing the tab keeps the run', async ({ context, page }) => {
  await start(page)
  await expect.poll(() => minutes(page), { timeout: 15_000 }).toBeGreaterThan(7 * 60 + 2)
  const closedAt = await minutes(page)
  await page.close({ runBeforeUnload: true })

  const later = await context.newPage()
  await later.waitForTimeout(2000)
  await later.goto('/')
  const saved = await later.getByText(/^Tersimpan pada/).textContent()
  const [, hour, minute] = /(\d\d)\.(\d\d)$/.exec(saved ?? '') ?? []
  const savedAt = Number(hour) * 60 + Number(minute)
  // The clock on screen may be up to a second old, which is one simulated minute.
  expect(savedAt).toBeGreaterThanOrEqual(closedAt)
  expect(savedAt).toBeLessThanOrEqual(closedAt + 2)

  await later.getByRole('button', { name: 'Lanjutkan' }).click()
  await expect(clock(later)).toBeVisible()
  expect(await minutes(later)).toBeLessThanOrEqual(savedAt + 3)
})

test('a reload returns to the same factory', async ({ page }) => {
  await start(page)
  await expect.poll(() => minutes(page), { timeout: 15_000 }).toBeGreaterThan(7 * 60 + 2)
  const before = await minutes(page)
  await page.reload()
  await expect(clock(page)).toBeVisible()
  expect(await minutes(page)).toBeGreaterThanOrEqual(before)
})

test('a hidden page pauses the run and never jumps ahead', async ({ page }) => {
  await start(page)
  const setVisibility = (state: string) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { value, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, state)
  await setVisibility('hidden')
  await page.waitForTimeout(1200)
  const hiddenAt = await minutes(page)
  await page.waitForTimeout(4000)
  expect(await minutes(page)).toBe(hiddenAt)
  await setVisibility('visible')
  await page.waitForTimeout(1500)
  const after = await minutes(page)
  expect(after).toBeGreaterThan(hiddenAt)
  expect(after).toBeLessThanOrEqual(hiddenAt + 4)
})

test('a second tab may look, and takes over when the first one closes', async ({
  context,
  page,
}) => {
  await start(page)
  const second = await context.newPage()
  await second.goto('/')
  await second.getByRole('button', { name: 'Lanjutkan' }).click()
  await expect(second.getByText(/sedang berjalan di tab lain/)).toBeVisible()
  await expect(second.getByRole('button', { name: 'Jeda', exact: true })).toBeDisabled()

  await page.close({ runBeforeUnload: true })
  await second.getByRole('button', { name: 'Lanjutkan di tab ini' }).click()
  await expect(second.getByRole('button', { name: 'Jeda', exact: true })).toBeEnabled()
  const before = await minutes(second)
  await expect.poll(() => minutes(second)).toBeGreaterThan(before)
})

test('a crash is explained and the last save can be continued', async ({ page }) => {
  await page.addInitScript(() => {
    const Original = Worker
    window.Worker = class extends Original {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        window.addEventListener('break-worker', () => {
          this.postMessage('nonsense')
        })
      }
    }
  })
  await start(page)
  await page.evaluate(() => window.dispatchEvent(new Event('break-worker')))
  await expect(page.getByText('Simulasi berhenti karena kesalahan')).toBeVisible()
  await page.getByRole('button', { name: 'Lanjutkan dari simpanan terakhir' }).click()
  await expect(clock(page)).toBeVisible()
})

test('without storage the factory still runs, and says it is not saved', async ({ page }) => {
  await page.route(/worker-.*\.js$/, async (route) => {
    const response = await route.fetch()
    const blocked = `Object.defineProperty(self,'indexedDB',{get(){throw new Error('blocked')}});`
    await route.fulfill({ response, body: blocked + (await response.text()) })
  })
  await start(page)
  await expect(page.getByText(/tidak mengizinkan penyimpanan/)).toBeVisible()
  const before = await minutes(page)
  await expect.poll(() => minutes(page)).toBeGreaterThan(before)
})

test('a damaged save is ignored', async ({ page }) => {
  const save = savedAfter(3600)
  await putSave(page, { ...save, run: { ...save.run, buffers: ['lots'] } })
  await expect(page.getByRole('button', { name: 'Mulai pabrik' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Lanjutkan' })).toHaveCount(0)
})

test('a break can be skipped', async ({ page }) => {
  await putSave(page, savedAfter(4 * 3600 + 120))
  await page.getByRole('button', { name: 'Lanjutkan' }).click()
  await expect(page.getByText('Istirahat sampai 11.30.')).toBeVisible()
  await page.getByRole('button', { name: 'Lanjutkan' }).click()
  await page.getByRole('button', { name: 'Lewati istirahat' }).click()
  await expect.poll(() => minutes(page)).toBeGreaterThanOrEqual(11 * 60 + 30)
  await expect(machine(page, 'Ekstruder')).toHaveAccessibleName(/Berjalan/)
})

for (const language of languages) {
  for (const theme of themes) {
    test(`a stopped line is readable in ${language}, ${theme}`, async ({ page, hasTouch }) => {
      const problems = collectProblems(page)
      await putSave(page, savedAfter(7200, 5400))
      await openWith(page, '/', language, theme)
      const resume = { id: 'Lanjutkan', en: 'Continue', zh: '继续' }[language]
      await page.getByRole('button', { name: resume, exact: true }).click()
      await expect(clock(page)).toBeVisible()
      await expectNoSidewaysScroll(page)

      const look = async () => {
        await settle(page)
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
          .analyze()
        expect
          .soft(
            violations.map(
              ({ id, nodes }) =>
                `${id}: ${nodes.map(({ html }) => html.slice(0, 200)).join('\n  ')}`,
            ),
          )
          .toEqual([])
        if (!hasTouch) return
        const small = await page
          .locator('a:visible, button:visible, [role=button]:visible')
          .evaluateAll((elements) =>
            elements
              .map((element) => ({ box: element.getBoundingClientRect(), html: element.outerHTML }))
              .filter(({ box }) => box.width < 44 || box.height < 44)
              .map(({ box, html }) => `${box.width}x${box.height} ${html.slice(0, 120)}`),
          )
        expect.soft(small).toEqual([])
      }
      await look()
      await page.locator('[role=button][data-state=down]').first().click()
      await expect(page.locator('dl')).toBeVisible()
      await look()
      expect(problems).toEqual([])
    })
  }
}
