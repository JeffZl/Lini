import type { Template } from '@/engine/template'
import { unitPieces, units, type Blueprint, type Portion, type Unit } from './blueprint'
import { tidy } from './tidy'

/** Turns one of the six factories into a blueprint that can be changed. */

const unitOf = (key: string): Unit => {
  const unit = units.find((known) => `unit.${known}` === key)
  if (!unit) throw new Error(`The builder does not know the unit ${key}.`)
  return unit
}

/** What a machine takes and makes, in amounts that people would write down. */
export function portionsOf(template: Template, row: number) {
  const machine = template.machines[row]
  if (!machine) throw new Error(`There is no machine ${row}.`)
  const portion = ({ material, pieces }: { material: string; pieces: number }): Portion => {
    const unit = unitOf(template.materials.find(({ id }) => id === material)?.unit ?? '')
    return { unit, amount: pieces / unitPieces[unit] }
  }
  const takes = machine.takes.map(portion)
  const makes = portion(machine.makes)
  const piecesPerUnit = unitPieces[makes.unit]
  const [only] = takes
  if (machine.kind === 'batch' || takes.length > 1 || !only) return { takes, makes, piecesPerUnit }
  // Of other machines only the ratio counts: 1 roll for 400 bags reads better than 0.005 for 2.
  const each = makes.amount / only.amount
  const whole = Math.abs(each - Math.round(each)) < 1e-9 && each >= 1
  return {
    takes: [{ ...only, amount: whole ? 1 : Number((1 / each).toFixed(3)) }],
    makes: { ...makes, amount: whole ? Math.round(each) : 1 },
    piecesPerUnit,
  }
}

export function copyFactory(
  template: Template,
  id: string,
  name: string,
  translate: (key: string) => string,
  startOf: (
    typeId: string,
  ) => Omit<Blueprint['machines'][number], 'id' | 'type' | 'name' | 'x' | 'y' | 'to'>,
): Blueprint {
  const { machines } = template
  const drawn: Blueprint = {
    format: 1,
    id,
    version: 1,
    name,
    products: template.products.slice(0, 4).map((product) => ({
      name: translate(product.name),
      margin: product.margin,
    })),
    machines: machines.map((machine, row) => {
      const next = machines.findIndex(({ takes }) =>
        takes.some(({ material }) => material === machine.makes.material),
      )
      const input =
        machines[next]?.takes.findIndex(({ material }) => material === machine.makes.material) ?? 0
      return {
        id: `m${row + 1}`,
        type: `${template.id}.${machine.id}`,
        name: null,
        x: 0,
        y: 0,
        ...startOf(`${template.id}.${machine.id}`),
        to: next < 0 ? null : { machine: `m${next + 1}`, input },
      }
    }),
  }
  return { ...drawn, machines: tidy(drawn.machines) }
}
