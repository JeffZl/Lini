import {
  limits,
  unitPieces,
  type Blueprint,
  type BlueprintMachine,
  type Portion,
} from './blueprint'
import { findType } from './catalogue'
import { suggestedBuffer, cycleOf, inOrder, paces } from './shape'

/** Everything that has to be right before a drawn factory can run, in words for people. */

export type Problem = {
  /** The machine it belongs to, or null for the whole factory. */
  machineId: string | null
} & (
  | {
      code:
        | 'noMachines'
        | 'noName'
        | 'noProductName'
        | 'unknownType'
        | 'twoEnds'
        | 'loop'
        | 'noSuchMachine'
        | 'inputTaken'
        | 'wrongInputs'
        | 'amountTooSmall'
        | 'amountTooLarge'
        | 'cycleTooLong'
        | 'lineTooSlow'
        | 'cannotRun'
    }
  | { code: 'unitMismatch'; makes: Portion['unit']; takes: Portion['unit']; next: string }
  | { code: 'bufferTooSmall'; least: number }
)

/** The longest that one batch or item may take, in hours. */
const longestCycle = 2
/** Finished units an hour. A slower line would show nothing for a whole shift. */
const slowestLine = 1

export function checkBlueprint(blueprint: Blueprint): Problem[] {
  const { machines, name, products } = blueprint
  const problems: Problem[] = []
  if (name.trim() === '') problems.push({ machineId: null, code: 'noName' })
  if (products.some((product) => product.name.trim() === '')) {
    problems.push({ machineId: null, code: 'noProductName' })
  }
  if (machines.length === 0) return [...problems, { machineId: null, code: 'noMachines' }]

  for (const machine of machines)
    problems.push(...checkAlone(machine), ...checkNext(machine, machines))

  const loops = machines.filter((machine) => isInLoop(machine, machines))
  for (const { id } of loops) problems.push({ machineId: id, code: 'loop' })
  const ends = machines.filter(({ to }) => to === null)
  if (ends.length > 1) {
    for (const { id } of ends) problems.push({ machineId: id, code: 'twoEnds' })
  }
  if (problems.some(({ machineId }) => machineId !== null)) return problems

  const order = inOrder(machines)
  const { finished } = paces(order)
  if (finished < slowestLine) problems.push({ machineId: null, code: 'lineTooSlow' })
  for (const machine of order) {
    if (machine.to === null) continue
    const least = suggestedBuffer(machine, order)
    if (machine.buffer < least) {
      problems.push({ machineId: machine.id, code: 'bufferTooSmall', least })
    }
  }
  return problems
}

function checkAlone(machine: BlueprintMachine): Problem[] {
  const { id: machineId, type, takes, makes, perHour } = machine
  const kind = findType(type)?.kind
  if (!kind) return [{ machineId, code: 'unknownType' }]
  if ((kind === 'assembly') !== takes.length > 1) return [{ machineId, code: 'wrongInputs' }]
  const amounts = [...takes, makes].map(({ unit, amount }) => amount * unitPieces[unit])
  if (amounts.some((pieces) => Math.round(pieces) < 1))
    return [{ machineId, code: 'amountTooSmall' }]
  if (amounts.some((pieces) => pieces > 1_000_000)) return [{ machineId, code: 'amountTooLarge' }]
  const cycle = cycleOf(machine)
  const hours = cycle.makes / (perHour * unitPieces[makes.unit])
  return hours > longestCycle ? [{ machineId, code: 'cycleTooLong' }] : []
}

function checkNext(machine: BlueprintMachine, machines: readonly BlueprintMachine[]): Problem[] {
  const { id: machineId, to, makes } = machine
  if (!to) return []
  const next = machines.find(({ id }) => id === to.machine)
  const input = next?.takes[to.input]
  if (!next || !input) return [{ machineId, code: 'noSuchMachine' }]
  const problems: Problem[] = []
  const first = machines.find(
    (other) => other.to?.machine === to.machine && other.to.input === to.input,
  )
  if (first !== machine) problems.push({ machineId, code: 'inputTaken' })
  if (input.unit !== makes.unit) {
    problems.push({
      machineId,
      code: 'unitMismatch',
      makes: makes.unit,
      takes: input.unit,
      next: next.id,
    })
  }
  return problems
}

/** Whether following the connections from a machine leads back to it. */
export function isInLoop(start: BlueprintMachine, machines: readonly BlueprintMachine[]): boolean {
  let at = start.to?.machine
  for (let step = 0; at !== undefined && step < limits.machines; step++) {
    if (at === start.id) return true
    at = machines.find(({ id }) => id === at)?.to?.machine
  }
  return false
}
