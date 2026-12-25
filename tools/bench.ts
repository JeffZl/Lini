import { prepareLine } from '@/engine/line'
import { advance, createRun } from '@/engine/run'
import { templates } from '@/templates'

/**
 * Times eight simulated weeks, which reports will need in one go.
 * Run it on its own: a busy computer makes the result meaningless.
 */

const weeks = 8
const tries = 3
/** Reports aim for 5 seconds on a mid-range phone, which is a few times slower than a PC. */
const limit = 1500

for (const template of templates) {
  const line = prepareLine(template)
  let best = Infinity
  for (let seed = 1; seed <= tries; seed++) {
    const run = createRun(line, { seed, startTime: 0, crew: 'automatic' })
    const began = performance.now()
    advance(line, run, weeks * 7 * 24 * 3600)
    best = Math.min(best, performance.now() - began)
  }
  const slow = best > limit
  console.log(
    `${template.id}: ${weeks} weeks in ${Math.round(best)} ms${slow ? `, over the ${limit} ms limit` : ''}`,
  )
  if (slow) process.exitCode = 1
}
