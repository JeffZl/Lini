import { expect, type Page } from '@playwright/test'
import { saveVersion, type SavedRun } from '@/storage/savedRun'
import { act, findLine, newSession, step } from '@/worker/session'

/** What the tests of a running factory share. */

export const clock = (page: Page) => page.getByTestId('clock')
export const minutes = async (page: Page) => {
  const [hour, minute] = ((await clock(page).textContent()) ?? '').split(/[.:]/).map(Number)
  return (hour ?? NaN) * 60 + (minute ?? NaN)
}
export const machine = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}:`) })
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 0) < 768

export async function start(page: Page, factory = 'Kantong plastik') {
  await page.goto('/')
  await page.getByRole('button', { name: `Mulai pabrik ${factory}` }).click()
  await expect(clock(page)).toBeVisible()
}

export async function cause(page: Page, problem: string) {
  if (isPhone(page)) await page.getByRole('button', { name: 'Buat masalah' }).click()
  await page.getByRole('button', { name: problem }).click()
}

/** A run that has been going for a while, as the app would have saved it. */
export function savedAfter(
  seconds: number,
  jamAt?: number,
  factoryId = 'plastic',
  seed = 5,
  jam = { machineId: 'cutter', faultId: 'bladeJam' },
): SavedRun {
  const line = findLine(factoryId)
  if (!line) throw new Error('missing factory')
  const session = newSession(line, seed, Date.UTC(2026, 0, 5) / 1000)
  if (jamAt !== undefined) {
    step(session, jamAt)
    act(session, { type: 'causeFault', ...jam })
    step(session, seconds - jamAt)
  } else {
    step(session, seconds)
  }
  const { run, monitor, actions } = session
  return {
    version: saveVersion,
    factoryId,
    savedAt: 1,
    run,
    monitor,
    actions,
    speed: 60,
    paused: true,
    role: 'technician',
    challenge: null,
  }
}

/** The same, in which no machine happens to be broken by then. */
export function healthyAfter(seconds: number): SavedRun {
  for (let seed = 1; seed < 100; seed++) {
    const save = savedAfter(seconds, undefined, 'plastic', seed)
    if (save.run.machines.every(({ brokenBy }) => brokenBy < 0)) return save
  }
  throw new Error('no healthy run')
}

const previewName = {
  id: 'Contoh pita status selama satu sif',
  en: 'Example of a state ribbon over one shift',
  zh: '一个班次的状态带示例',
}

export async function putSave(page: Page, save: unknown, language: 'id' | 'en' | 'zh' = 'id') {
  await page.goto('/')
  await expect(page.getByRole('img', { name: previewName[language] }).first()).toBeVisible()
  await page.evaluate(
    ({ value, key }) =>
      new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open('lini')
        opening.onerror = () => {
          reject(new Error('no database'))
        }
        opening.onsuccess = () => {
          const change = opening.result.transaction('runs', 'readwrite')
          change.objectStore('runs').put(value, key)
          change.oncomplete = () => {
            opening.result.close()
            resolve()
          }
        }
      }),
    { value: save, key: (save as Partial<SavedRun> | null)?.factoryId ?? 'plastic' },
  )
  await page.reload()
}

/** Opens the saved run, still paused. */
export async function resume(page: Page, language: 'id' | 'en' | 'zh' = 'id') {
  const name = { id: 'Lanjutkan', en: 'Continue', zh: '继续' }[language]
  await page.getByRole('button', { name, exact: true }).click()
  await expect(clock(page)).toBeVisible()
}

export async function switchRole(page: Page, role: 'Operator' | 'Teknisi' | 'Manajer') {
  await page.getByRole('button', { name: /^Peran:/ }).click()
  await page.getByRole('menuitemradio', { name: new RegExp(`^${role}`) }).click()
  await expect(page.getByRole('button', { name: `Peran: ${role}` })).toBeVisible()
}
