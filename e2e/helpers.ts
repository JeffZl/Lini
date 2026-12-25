import AxeBuilder from '@axe-core/playwright'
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
  '/builder',
  '/builder/customnosuch12',
  '/shared',
  '/challenges',
  '/tv',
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
    // From the test setup: only offline.spec.ts lets the service worker in.
    if (message.text() === 'Service Worker registration blocked by Playwright') return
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

/** Accessibility, and big enough targets on touch screens, of a page as it is now. */
export async function inspect(page: Page, hasTouch: boolean) {
  await settle(page)
  await expectNoSidewaysScroll(page)
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
    .analyze()
  expect
    .soft(
      violations.map(
        ({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html.slice(0, 200)).join('\n  ')}`,
      ),
    )
    .toEqual([])
  if (!hasTouch) return
  const small = await page
    .locator('a:visible, button:visible, select:visible, [role=button]:visible')
    .evaluateAll((elements) =>
      elements
        .map((element) => ({ box: element.getBoundingClientRect(), html: element.outerHTML }))
        .filter(({ box }) => box.width < 44 || box.height < 44)
        .map(({ box, html }) => `${box.width}x${box.height} ${html.slice(0, 120)}`),
    )
  expect.soft(small).toEqual([])
}
