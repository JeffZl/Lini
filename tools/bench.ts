import { spawnSync } from 'node:child_process'
import { templates } from '@/templates'
import { pastParts, simulatePast } from '@/worker/past'
import { findLine } from '@/worker/session'

/**
 * Times the eight weeks of past data that reports need in one go.
 * Run it on its own: a busy computer makes the result meaningless.
 */

const tries = 3
/**
 * Reports aim for 5 seconds on a mid-range phone, which is about four times slower than a PC.
 * The parts are made at the same time, so the slowest one counts.
 */
const limit = 1250
const today = Date.UTC(2026, 11, 25) / 1000

// Each factory gets a process of its own, as it gets workers of its own in the browser.
const [only] = process.argv.slice(2)
if (!only) {
  for (const { id } of templates) {
    const { status } = spawnSync(
      process.execPath,
      [...process.execArgv, ...process.argv.slice(1), id],
      {
        stdio: 'inherit',
      },
    )
    if (status !== 0) process.exitCode = 1
  }
} else {
  const id = only
  const line = findLine(id)
  if (!line) throw new Error(`There is no factory "${id}".`)
  const times = pastParts(today).map((part) => {
    let best = Infinity
    for (let count = 0; count < tries; count++) {
      const began = performance.now()
      const days = simulatePast(line, part)
      while (!days.next().done);
      best = Math.min(best, performance.now() - began)
    }
    return Math.round(best)
  })
  const slow = Math.max(...times) > limit
  console.log(
    `${id}: 8 weeks in parts of ${times.join(' and ')} ms${slow ? `, over the ${limit} ms limit` : ''}`,
  )
  if (slow) process.exitCode = 1
}
