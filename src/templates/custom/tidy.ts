import type { BlueprintMachine } from './blueprint'

/** Steps on the grid from one machine to the next, and from one branch to the next. */
export const spacing = { column: 12, row: 9 }

/** Puts every machine left of the one it supplies, with a row for each branch. */
export function tidy(machines: readonly BlueprintMachine[]): BlueprintMachine[] {
  const places = new Map<string, { step: number; lane: number }>()
  let lanes = 0

  const place = (machine: BlueprintMachine, step: number): number => {
    // Taken before its suppliers are looked at, so that a loop comes to an end.
    places.set(machine.id, { step, lane: lanes })
    const suppliers = machines
      .filter(({ id, to }) => to?.machine === machine.id && !places.has(id))
      .sort((a, b) => (a.to?.input ?? 0) - (b.to?.input ?? 0))
      .flatMap((supplier) => (places.has(supplier.id) ? [] : [place(supplier, step + 1)]))
    const lane = suppliers.length ? (Math.min(...suppliers) + Math.max(...suppliers)) / 2 : lanes++
    places.set(machine.id, { step, lane })
    return lane
  }
  for (const machine of machines) if (machine.to === null) place(machine, 0)
  // What is left goes round in a loop, or leads to a machine that is gone.
  for (const machine of machines) if (!places.has(machine.id)) place(machine, 0)

  const longest = Math.max(0, ...[...places.values()].map(({ step }) => step))
  return machines.map((machine) => {
    const { step, lane } = places.get(machine.id) ?? { step: 0, lane: 0 }
    return {
      ...machine,
      x: 1 + (longest - step) * spacing.column,
      y: 1 + Math.round(lane * spacing.row),
    }
  })
}
