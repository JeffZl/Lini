import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

/** Chinese fonts are several megabytes, and most visitors never need them. */
const isExtra = (name: string) => name.includes('noto-sans-sc')
/** The PDF library brings three parts for turning web pages into PDFs, which Lini never does. */
const neverUsed = /DevUiPage|\/(html2canvas|purify\.es|index\.es)-|\.map$/
const isLeftOut = (name: string) => neverUsed.test(name)

/** Adds /sw.js to the build, with the list of files it has to keep. */
export function offline(): Plugin {
  return {
    name: 'lini-offline',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const worker = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
        const favicon = readFileSync(new URL('../public/favicon.svg', import.meta.url))
        const names = Object.keys(bundle)
          .filter((name) => name !== 'index.html' && !isLeftOut(name))
          .sort()
        const files = ['/', '/favicon.svg', ...names.filter((name) => !isExtra(name)).map(path)]
        const extras = names.filter(isExtra).map(path)

        // Names in the bundle change with their content. The page itself and the icon do not.
        const page = bundle['index.html']
        const version = createHash('sha256')
          .update(JSON.stringify([files, extras]))
          .update(page?.type === 'asset' ? page.source : '')
          .update(favicon)
          .update(worker)
          .digest('hex')
          .slice(0, 12)
        const values = Object.entries({ files, extras, version }).map(
          ([name, value]) => `const ${name} = ${JSON.stringify(value)}\n`,
        )
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: values.join('') + worker })
      },
    },
  }
}

const path = (name: string) => `/${name}`
