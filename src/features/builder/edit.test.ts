import { describe, expect, it } from 'vitest'
import { checkBlueprint, findType, limits, tidy, type Blueprint } from '@/templates/custom'
import {
  addMachine,
  addPart,
  connect,
  machineSize,
  placeAt,
  removeMachine,
  removePart,
} from './edit'

const empty: Blueprint = {
  format: 1,
  id: 'customabcd1234',
  version: 1,
  name: 'Test',
  products: [{ name: 'Thing', margin: 1 }],
  machines: [],
}
const type = (id: string) => {
  const found = findType(id)
  if (!found) throw new Error(`no type ${id}`)
  return found
}
/** Adds machines one after the other, each at the end of the line. */
const build = (...types: string[]) =>
  types.reduce(({ blueprint, id }, next) => addMachine(blueprint, type(next), { after: id }), {
    blueprint: empty,
    id: '',
  }).blueprint
const goals = ({ machines }: Blueprint) =>
  machines.map(({ to }) => (to ? `${to.machine}:${to.input}` : null))

describe('building a line', () => {
  it('connects each new machine to the one before it', () => {
    const line = build('general.counting', 'general.counting', 'general.counting')
    expect(goals(line)).toEqual(['m2:0', 'm3:0', null])
    expect(checkBlueprint(line)).toEqual([])
  })

  it('never puts a new machine on top of another one', () => {
    let line = empty
    for (let count = 0; count < limits.machines; count++) {
      line = addMachine(line, type('general.counting'), { place: { x: 20, y: 5 } }).blueprint
    }
    line.machines.forEach((a, index) =>
      line.machines.slice(index + 1).forEach((b) => {
        expect(
          Math.abs(a.x - b.x) >= machineSize.width || Math.abs(a.y - b.y) >= machineSize.height,
        ).toBe(true)
      }),
    )
  })

  it('uses the free part of an assembly, and replaces a supplier on request', () => {
    let line = build('general.counting', 'general.assembly')
    line = addMachine(line, type('general.counting'), { place: { x: 0, y: 20 } }).blueprint
    line = connect(line, 'm3', 'm2')
    expect(goals(line)).toEqual(['m2:0', null, 'm2:1'])
    line = connect(line, 'm3', 'm2', 0)
    expect(goals(line)).toEqual([null, null, 'm2:0'])
  })

  it('lets go of connections when a machine or a part disappears', () => {
    let line = addPart(build('general.counting', 'general.assembly'), 'm2')
    line = addMachine(line, type('general.counting'), { place: { x: 0, y: 20 } }).blueprint
    line = connect(line, 'm3', 'm2', 2)
    expect(goals(removePart(line, 'm2', 1))).toEqual(['m2:0', null, 'm2:1'])
    expect(goals(removePart(line, 'm2', 0))).toEqual([null, null, 'm2:1'])
    expect(goals(removeMachine(line, 'm2'))).toEqual([null, null])
  })

  it('keeps machines on the floor', () => {
    expect(placeAt(-5, 1e9)).toEqual({ x: 0, y: limits.rows - machineSize.height * 2 })
  })

  it('tidies any drawing, also one that goes round in a circle', () => {
    let loop = build('general.counting', 'general.counting', 'general.counting')
    loop = connect(loop, 'm3', 'm1')
    const places = tidy(loop.machines).map(({ x, y }) => `${x},${y}`)
    expect(new Set(places).size).toBe(3)
    const straight = tidy(build(...Array.from({ length: 12 }, () => 'general.counting')).machines)
    expect(straight.every(({ x }) => x <= limits.columns - machineSize.width)).toBe(true)
    expect(new Set(straight.map(({ y }) => y)).size).toBe(1)
  })
})
