import {
  findType,
  limits,
  spacing,
  type Blueprint,
  type BlueprintMachine,
  type MachineType,
} from '@/templates/custom'

/** Every change the builder can make, as functions from one drawing to the next. */

/** Size of a machine on the floor, in steps of the grid. */
export const machineSize = { width: 10, height: 5 }

const changeMachines = (
  blueprint: Blueprint,
  change: (machines: BlueprintMachine[]) => BlueprintMachine[],
): Blueprint => ({ ...blueprint, machines: change(blueprint.machines) })

export const changeMachine = (
  blueprint: Blueprint,
  id: string,
  changes: Partial<BlueprintMachine>,
) =>
  changeMachines(blueprint, (machines) =>
    machines.map((machine) => (machine.id === id ? { ...machine, ...changes } : machine)),
  )

const inside = (value: number, most: number) => Math.min(most, Math.max(0, Math.round(value)))

export const placeAt = (x: number, y: number) => ({
  x: inside(x, limits.columns - machineSize.width),
  y: inside(y, limits.rows - machineSize.height * 2),
})

/** Adds a machine at a place, or else after the given one, which then supplies it. */
export function addMachine(
  blueprint: Blueprint,
  type: MachineType,
  { place, after }: { place?: { x: number; y: number }; after?: string | undefined },
): { blueprint: Blueprint; id: string } {
  const { machines } = blueprint
  const numbers = machines.map(({ id }) => Number(id.slice(1)))
  const id = `m${Math.max(0, ...numbers) + 1}`
  const before = place
    ? undefined
    : (machines.find((machine) => machine.id === after) ?? machines.at(-1))
  const wanted = place ?? (before ? { x: before.x + spacing.column, y: before.y } : { x: 1, y: 1 })
  const added: BlueprintMachine = {
    id,
    type: type.id,
    name: null,
    ...freePlace(machines, wanted),
    to: null,
    ...type.start,
  }
  const next = { ...blueprint, machines: [...machines, added] }
  if (!before || before.to) return { blueprint: next, id }
  return { blueprint: connect(next, before.id, id), id }
}

/** The nearest place below that no other machine covers. */
function freePlace(machines: readonly BlueprintMachine[], { x, y }: { x: number; y: number }) {
  let place = placeAt(x, y)
  for (let tries = 0; tries < limits.machines; tries++) {
    const covered = machines.some(
      (other) =>
        Math.abs(other.x - place.x) < machineSize.width &&
        Math.abs(other.y - place.y) < machineSize.height + 2,
    )
    if (!covered) break
    place = placeAt(place.x, place.y + spacing.row)
  }
  return place
}

export const removeMachine = (blueprint: Blueprint, id: string) =>
  changeMachines(blueprint, (machines) =>
    machines
      .filter((machine) => machine.id !== id)
      .map((machine) => (machine.to?.machine === id ? { ...machine, to: null } : machine)),
  )

/** Connects two machines. Whatever supplied that input before is disconnected. */
export function connect(blueprint: Blueprint, from: string, target: string, wanted?: number) {
  const source = blueprint.machines.find(({ id }) => id === from)
  const goal = blueprint.machines.find(({ id }) => id === target)
  if (!source || !goal || source === goal) return blueprint
  const isFree = (input: number) =>
    !blueprint.machines.some(
      ({ id, to }) => id !== from && to?.machine === target && to.input === input,
    )
  const free = goal.takes.map((_, input) => input).filter(isFree)
  const fitting = free.find((input) => goal.takes[input]?.unit === source.makes.unit)
  const input = wanted ?? fitting ?? free[0] ?? 0
  return changeMachines(blueprint, (machines) =>
    machines.map((machine) => {
      if (machine.id === from) return { ...machine, to: { machine: target, input } }
      const replaced = machine.to?.machine === target && machine.to.input === input
      return replaced ? { ...machine, to: null } : machine
    }),
  )
}

export const disconnect = (blueprint: Blueprint, id: string) =>
  changeMachine(blueprint, id, { to: null })

export function addPart(blueprint: Blueprint, id: string) {
  const machine = blueprint.machines.find((candidate) => candidate.id === id)
  if (!machine || machine.takes.length >= limits.inputs) return blueprint
  return changeMachine(blueprint, id, { takes: [...machine.takes, { unit: 'piece', amount: 1 }] })
}

/** The machine that supplied it is disconnected, and the others keep their own part. */
export function removePart(blueprint: Blueprint, id: string, part: number) {
  return changeMachines(blueprint, (machines) =>
    machines.map((machine) => {
      const { to } = machine
      if (machine.id === id) {
        return { ...machine, takes: machine.takes.filter((_, input) => input !== part) }
      }
      if (to?.machine !== id || to.input < part) return machine
      return { ...machine, to: to.input === part ? null : { ...to, input: to.input - 1 } }
    }),
  )
}

export const startOf = (typeId: string) => {
  const type = findType(typeId)
  if (!type) throw new Error(`There is no machine type "${typeId}".`)
  return type.start
}
