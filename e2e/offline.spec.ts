import { createReadStream, existsSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { cause, clock, machine } from './runs'

test.use({ serviceWorkers: 'allow' })

const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
}

/** A site that can really be switched off, which is stricter than an offline setting. */
async function serve() {
  const server = createServer((request, response) => {
    const wanted = join('dist', new URL(request.url ?? '/', 'http://site').pathname)
    const file = extname(wanted) && existsSync(wanted) ? wanted : join('dist', 'index.html')
    response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream')
    createReadStream(file).pipe(response)
  })
  await new Promise<void>((resolve) => {
    server.listen(0, 'localhost', resolve)
  })
  return { server, address: `http://localhost:${(server.address() as AddressInfo).port}` }
}

const switchOff = (server: Server) =>
  new Promise<void>((resolve) => {
    server.close(() => resolve())
    server.closeAllConnections()
  })

test('the whole app works after one visit, with the site switched off', async ({ page }) => {
  const { server, address } = await serve()
  await page.goto(address)
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await switchOff(server)
  await expect(fetch(address)).rejects.toThrow()

  // Pages, the simulation, and what loads only when it is needed.
  await page.goto(`${address}/builder`)
  await expect(page.locator('h1')).toHaveText('Rancang pabrik')
  await page.goto(address)
  await page.getByRole('button', { name: 'Mulai pabrik Kantong plastik' }).click()
  await expect(clock(page)).toBeVisible()
  await cause(page, 'Pisau macet')
  await expect(page.locator('[role=button][data-state=down]')).toBeVisible()
  await page.reload()
  await expect(machine(page, 'Potong dan segel')).toBeVisible()

  await page.goto(`${address}/reports`)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /PDF/ }).click()
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/)
})
