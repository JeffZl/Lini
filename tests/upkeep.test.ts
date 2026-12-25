import { expect, it } from 'vitest'
import { prepareLine } from '@/engine/line'
import { advance, createRun } from '@/engine/run'
import type { Template } from '@/engine/template'
import { templates } from '@/templates'

/** Preventive work has to pay off, in every factory. */

const weeks = 3 * 7 * 24 * 3600
const seeds = [1, 2, 3, 4, 5, 6]

function breakdowns(template: Template, seed: number, serviced: boolean) {
  const line = prepareLine(template)
  // Both begin with the same wear, but only one of them is ever serviced.
  const run = createRun(line, { seed, startTime: 0, crew: 'automatic', used: true })
  const cared = serviced
    ? line
    : prepareLine({
        ...template,
        machines: template.machines.map((machine) => ({
          ...machine,
          service: { ...machine.service, everyHours: 1e6 },
        })),
      })
  // No care keeps labels or wrap from running out.
  const supplies = new Set(
    template.machines.flatMap(({ faults }) =>
      faults.filter(({ kind }) => kind === 'supply').map(({ id }) => id),
    ),
  )
  return advance(cared, run, weeks).breakdowns.filter(({ faultId }) => !supplies.has(faultId))
    .length
}

it.each(templates.map((template) => [template.id, template] as const))(
  'preventive work makes %s break down less often',
  (_id, template) => {
    const total = (serviced: boolean) =>
      seeds.reduce((sum, seed) => sum + breakdowns(template, seed, serviced), 0)
    expect(total(true)).toBeLessThan(total(false) * 0.85)
  },
  60_000,
)
