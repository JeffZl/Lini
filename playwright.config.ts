import { defineConfig } from '@playwright/test'

const port = 4173

/** The four sizes every page must work at. 1024 is also a tablet held sideways. */
const sizes = [
  { name: 'phone', width: 360, height: 780, hasTouch: true },
  { name: 'tablet', width: 768, height: 1024, hasTouch: true },
  { name: 'tablet-landscape', width: 1024, height: 768, hasTouch: true },
  { name: 'desktop', width: 1440, height: 900, hasTouch: false },
]

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : '50%',
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${port}`,
    locale: 'id-ID',
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
  },
  projects: sizes.map(({ name, width, height, hasTouch }) => ({
    name,
    use: { browserName: 'chromium', viewport: { width, height }, hasTouch },
  })),
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --strictPort`,
    env: { LINI_DEV_PAGES: '1' },
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
