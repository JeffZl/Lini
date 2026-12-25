import { chromium, type Page } from '@playwright/test'
import { preview } from 'vite'
import { toCode } from '@/features/builder/share'
import type { Blueprint } from '@/templates/custom'
import { templates } from '@/templates'
import { findLine, newSession, step, takeLedger, takeSnapshot } from '@/worker/session'
import { lineOf } from '@/worker/customFactories'

/**
 * Measures the largest factories at 60x in a real browser: how smoothly the floor page
 * draws, and how soon a broken machine shows. Needs `pnpm build` first, and a quiet computer.
 *
 * Slowing the processor only slows the page, not the worker. The worker is timed apart.
 */

const seconds = 10
const sizes = [
  { name: 'desktop', width: 1440, height: 900, slower: 1 },
  { name: 'phone, 4x slower', width: 360, height: 780, slower: 4 },
]

/** The most machines the builder allows: eleven that lead to each other, and a joining one. */
const longest: Blueprint = {
  format: 1,
  id: 'customspeed123',
  version: 1,
  name: 'Speed',
  products: [{ name: 'Thing', margin: 1000 }],
  machines: Array.from({ length: 12 }, (_, index) => ({
    id: `m${index + 1}`,
    type: 'general.counting',
    name: `Machine ${index + 1}`,
    x: index * 12,
    y: 1,
    takes: [{ unit: 'piece' as const, amount: 1 }],
    makes: { unit: 'piece' as const, amount: 1 },
    to: index < 11 ? { machine: `m${index + 2}`, input: 0 } : null,
    perHour: 600 + index,
    buffer: 200,
    rejects: 1,
    stations: 1,
    failures: 5,
    setupMinutes: 5,
  })),
}

const byMachines = [...templates].sort((a, b) => b.machines.length - a.machines.length)
const largest = byMachines[0]
if (!largest) throw new Error('There is no factory.')

/** Time for one tick of the worker, which comes four times a second. */
function timeTick(factory: string | Blueprint) {
  const line = typeof factory === 'string' ? findLine(factory) : lineOf(factory)
  if (!line) throw new Error('This factory cannot run.')
  const session = newSession(line, 1, 0)
  const times: number[] = []
  for (let tick = 0; tick < 2000; tick++) {
    const began = performance.now()
    step(session, 15)
    if (tick % 4 === 0) takeLedger(session)
    takeSnapshot(session, { readOnly: false, canContinue: false, saving: true })
    times.push(performance.now() - began)
  }
  return times.sort((a, b) => a - b)[Math.floor(times.length * 0.99)] ?? NaN
}

async function measure(page: Page) {
  const before = await page.getByTestId('clock').textContent()
  const frames = await page.evaluate(
    (length) =>
      new Promise<number[]>((resolve) => {
        const gaps: number[] = []
        const began = performance.now()
        let last = began
        const next = (now: number) => {
          gaps.push(now - last)
          last = now
          if (now - began < length) requestAnimationFrame(next)
          else resolve(gaps.slice(1))
        }
        requestAnimationFrame(next)
      }),
    seconds * 1000,
  )
  const after = await page.getByTestId('clock').textContent()
  const sorted = [...frames].sort((a, b) => a - b)
  const at = (share: number) => sorted[Math.floor((sorted.length - 1) * share)] ?? NaN
  return {
    'frames per second': Math.round((frames.length / frames.reduce((a, b) => a + b, 0)) * 1000),
    'slowest 1% (ms)': Math.round(at(0.99)),
    'worst (ms)': Math.round(at(1)),
    clock: `${before} to ${after}`,
  }
}

/** From the tap until the machine is drawn as stopped. */
async function timeBreak(page: Page, isPhone: boolean, machine: number, fault: string) {
  if (isPhone) await page.getByRole('button', { name: 'Cause a problem' }).click()
  const button = page
    .getByRole('group')
    .filter({ has: page.getByRole('heading', { level: 3 }) })
    .nth(machine)
    .getByRole('button', { name: fault })
  return button.evaluate(
    (element) =>
      new Promise<number>((resolve) => {
        const began = performance.now()
        const look = () => {
          if (document.querySelector('[role=button][data-state=down]')) {
            resolve(Math.round(performance.now() - began))
          } else requestAnimationFrame(look)
        }
        ;(element as HTMLElement).click()
        requestAnimationFrame(look)
      }),
  )
}

const server = await preview({ preview: { port: 4180, strictPort: true }, logLevel: 'error' })
const site = 'http://localhost:4180'
const browser = await chromium.launch()
const results: Record<string, unknown>[] = []
try {
  for (const { name, width, height, slower } of sizes) {
    for (const [factory, count] of [
      [largest.id, largest.machines.length],
      ['drawn', longest.machines.length],
    ] as const) {
      const context = await browser.newContext({
        viewport: { width, height },
        locale: 'en-US',
        serviceWorkers: 'block',
      })
      const page = await context.newPage()
      // tsx wraps functions with this helper, which does not exist inside the page.
      await page.addInitScript('globalThis.__name = (value) => value')
      if (factory === 'drawn') {
        await page.goto(`${site}/shared#${await toCode(longest)}`)
        await page.getByRole('button', { name: 'Save to my factories' }).click()
        await page.getByRole('button', { name: 'Run factory' }).click()
      } else {
        await page.goto(site)
        await page.getByRole('button', { name: /^Start factory Furniture/ }).click()
      }
      await page.getByTestId('clock').waitFor()
      const devtools = await context.newCDPSession(page)
      await devtools.send('Emulation.setCPUThrottlingRate', { rate: slower })
      const drawn = await measure(page)
      const isDrawn = factory === 'drawn'
      const breaks = await timeBreak(page, width < 768, 0, isDrawn ? 'Jam' : 'Board stuck')
      results.push({
        screen: name,
        machines: count,
        ...drawn,
        'break shows after (ms)': breaks,
      })
      await context.close()
    }
  }
} finally {
  await browser.close()
  await server.close()
}
console.table(results)
console.log(
  `Worker, 99% of ticks within: ${timeTick(largest.id).toFixed(2)} ms for ${largest.id}, ` +
    `${timeTick(longest).toFixed(2)} ms for 12 machines. A tick comes every 250 ms.`,
)
