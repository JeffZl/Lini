import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { offline } from './offline/plugin'

export default defineConfig(({ command }) => {
  // /dev/ui exists locally and on Vercel previews, never on the live site.
  // LINI_DEV_PAGES=1 adds it to a local build, which the browser tests use.
  const showDevPages =
    command === 'serve' ||
    process.env.VERCEL_ENV === 'preview' ||
    process.env.LINI_DEV_PAGES === '1'

  return {
    plugins: [react(), tailwindcss(), offline()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    define: { __SHOW_DEV_PAGES__: JSON.stringify(showDevPages) },
    test: {
      include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    },
  }
})
