import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import {
  collectProblems,
  expectNoSidewaysScroll,
  languages,
  openWith,
  routes,
  settle,
  themes,
} from './helpers'

for (const language of languages) {
  for (const theme of themes) {
    test(`every page works in ${language}, ${theme}`, async ({ page }) => {
      const problems = collectProblems(page)
      for (const route of routes) {
        await test.step(route, async () => {
          await openWith(page, route, language, theme)
          if (route === '/') await expect(page.locator('main button').first()).toBeEnabled()
          await settle(page)
          await expectNoSidewaysScroll(page)
          const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
            .analyze()
          expect
            .soft(
              violations.map(
                ({ id, nodes }) =>
                  `${id}: ${nodes.map((node) => `${node.html.slice(0, 160)} ${node.any[0]?.message ?? ''}`).join('\n  ')}`,
              ),
            )
            .toEqual([])
        })
      }
      expect(problems).toEqual([])
    })
  }
}

test('everything tappable is at least 44 px on touch screens', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'used with a mouse')
  for (const route of routes) {
    await openWith(page, route, 'id', 'light')
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true)
    const small = await page
      .locator('a:visible, button:visible, input:visible, [role=button]:visible')
      .evaluateAll((elements) =>
        elements
          .map((element) => ({ box: element.getBoundingClientRect(), html: element.outerHTML }))
          .filter(({ box }) => box.top >= 0 && (box.width < 44 || box.height < 44))
          .map(({ box, html }) => `${box.width}x${box.height} ${html.slice(0, 120)}`),
      )
    expect.soft(small, route).toEqual([])
  }
})
