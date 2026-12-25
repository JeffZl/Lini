import { expect, type Page } from '@playwright/test'

export const languages = ['id', 'en', 'zh'] as const
export const themes = ['light', 'dark'] as const
export const routes = [
  '/',
  '/floor',
  '/alarms',
  '/downtime',
  '/orders',
  '/quality',
  '/maintenance',
  '/reports',
  '/more',
  '/dev/ui',
  '/no-such-page',
]

export async function openWith(page: Page, path: string, language: string, theme: string) {
  await page.addInitScript(
    ([savedLanguage, savedTheme]) => {
      localStorage.setItem('lini.language', savedLanguage ?? '')
      localStorage.setItem('lini.theme', savedTheme ?? '')
    },
    [language, theme],
  )
  await page.goto(path)
  await expect(page.locator('h1')).toBeVisible()
}

/** Waits until nothing fades or slides, so colors and sizes are the final ones. */
export async function settle(page: Page) {
  await page.waitForLoadState('networkidle')
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.getAnimations().filter((animation) => {
            const end = animation.effect?.getComputedTiming().endTime
            return animation.playState === 'running' && end !== Infinity
          }).length,
      ),
    )
    .toBe(0)
}

/** Collects anything the browser complains about while a test runs. */
export function collectProblems(page: Page) {
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text())
  })
  return problems
}

export async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBe(0)
}
