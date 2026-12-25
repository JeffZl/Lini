import { parseArgs } from 'node:util'
import { materialBalance } from '@/engine/balance'
import { execute } from '@/engine/execute'
import { prepareLine, type Line } from '@/engine/line'
import { advance, createRun, type Run } from '@/engine/run'
import { outputOf } from '@/engine/template'
import en from '@/i18n/en.json'
import type { StateChange } from '@/model/signals'
import { machineStates, type MachineState } from '@/model/state'
import { noStates, oeeOf } from '@/monitoring/oee'
import { findTemplate, templates } from '@/templates'
import { rulesFor } from '@/worker/rules'

/**
 * Runs a factory in the terminal and prints a summary.
 * pnpm sim plastic --hours 8 --seed 1 --cause cutter:bladeJam@120
 */

const usage = `Usage: pnpm sim <factory> [--hours 8] [--seed 1] [--cause machine:fault@minute]
Factories: ${templates.map(({ id }) => id).join(', ')}`

function fail(message: string): never {
  console.error(`${message}\n${usage}`)
  process.exit(1)
}

function readOptions() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        hours: { type: 'string', default: '8' },
        seed: { type: 'string', default: '1' },
        cause: { type: 'string', multiple: true, default: [] },
      },
    })
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error))
  }
}

const { values, positionals } = readOptions()
const template = findTemplate(positionals[0] ?? '')
if (!template) fail(`Unknown factory "${positionals[0] ?? ''}".`)

const hours = Number(values.hours)
const seed = Number(values.seed)
if (!(hours > 0 && hours <= 24 * 366)) fail('--hours must be between 0 and 8784.')
if (!Number.isInteger(seed)) fail('--seed must be a whole number.')

const causes = values.cause.map((text) => {
  const match = /^(\w+):(\w+)@(\d+)$/.exec(text)
  if (!match) return fail(`Cannot read --cause "${text}".`)
  return { machineId: match[1] ?? '', faultId: match[2] ?? '', minute: Number(match[3]) }
})

function text(key: string): string {
  let found: unknown = en
  for (const part of key.split('.')) found = (found as Record<string, unknown> | undefined)?.[part]
  return typeof found === 'string' ? found : key
}

const minute = 60
const line: Line = prepareLine(template)
const start = (template.shifts[0]?.start ?? 0) * minute
const end = start + Math.round(hours * 3600)

interface Stop {
  machine: number
  state: MachineState
  start: number
  end: number
  reason: string
}

let run: Run = createRun(line, { seed, startTime: start, crew: 'automatic' })
const seconds = line.machines.map(
  () =>
    Object.fromEntries(machineStates.map((state) => [state, 0])) as Record<MachineState, number>,
)
const stops: Stop[] = []
const open = new Map<number, Stop>()
const perMark = Math.max(1, Math.ceil(hours / 8) * 5)
const marks = line.machines.map(() => '')
const letters: Record<MachineState, string> = {
  running: '─',
  starved: 's',
  blocked: 'b',
  down: 'X',
  setup: 'm',
  idle: ' ',
}

function reasonFor(index: number): string {
  const own = run.machines[index]
  const fault = own && line.machines[index]?.faults[own.brokenBy]
  return fault ? text(fault.template.name) : ''
}

function record({ machineId, from, to, time }: StateChange) {
  const index = line.machines.findIndex(({ template: { id } }) => id === machineId)
  const current = open.get(index)
  if (current && from === current.state) {
    current.end = time
    open.delete(index)
  }
  if (to === 'running' || to === 'idle') return
  const stop = {
    machine: index,
    state: to,
    start: time,
    end,
    reason: to === 'down' ? reasonFor(index) : '',
  }
  open.set(index, stop)
  stops.push(stop)
}

const began = performance.now()
for (let time = start, count = 0; time < end; time += minute, count++) {
  for (const cause of causes.filter((item) => item.minute === count)) {
    const done = execute(line, run, { type: 'causeFault', ...cause })
    if (!done.result.ok) fail(`Could not cause ${cause.faultId}: ${done.result.reason}.`)
    run = done.run
  }
  const step = advance(line, run, Math.min(minute, end - time), {
    onSecond: ({ machines }) => {
      machines.forEach(({ state }, index) => {
        const own = seconds[index]
        if (own) own[state]++
      })
    },
  })
  run = step.run
  step.changes.forEach(record)
  if (count % perMark === 0) {
    run.machines.forEach(({ state }, index) => {
      marks[index] += letters[state]
    })
  }
}
const took = performance.now() - began

const number = (value: number, digits = 0) =>
  value.toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const clock = (time: number) =>
  `${String(Math.floor(time / 3600) % 24).padStart(2, '0')}:${String(Math.floor(time / 60) % 60).padStart(2, '0')}`
const names = line.machines.map((machine) => text(machine.template.name))
const wide = Math.max(...names.map((name) => name.length)) + 2

console.log(
  `\n${text(template.name)}, simulated: ${hours} hours from ${clock(start)}, seed ${seed}\n`,
)

if (hours <= 24) {
  marks.forEach((row, index) => console.log(`${names[index]?.padEnd(wide)}${row}`))
  console.log(
    `\none mark = ${perMark} min   ─ running  s starved  b blocked  X down  m maintenance  (blank) not planned\n`,
  )
}

const header = ['', 'Good', 'Rejected', ...machineStates.map(stateName)]
function stateName(state: MachineState) {
  return text(`state.name.${state}`)
}
const rows = line.machines.map((_, index) => {
  const own = run.machines[index]
  const output = outputOf(line.template, index)
  if (!own || !output) return []
  const made = own.good + own.rejected
  return [
    names[index] ?? '',
    `${number(own.good / output.pieces)} ${text(output.unit)}`,
    made ? `${number((own.rejected / made) * 100, 1)}%` : '-',
    ...machineStates.map((state) => `${number((seconds[index]?.[state] ?? 0) / 60)} min`),
  ]
})
const widths = header.map((title, column) =>
  Math.max(title.length, ...rows.map((row) => row[column]?.length ?? 0)),
)
for (const row of [header, ...rows]) {
  console.log(
    row
      .map((cell, column) =>
        column ? cell.padStart((widths[column] ?? 0) + 3) : cell.padEnd(widths[column] ?? 0),
      )
      .join(''),
  )
}

const rules = rulesFor(line)
const slowest = run.machines[rules.bottleneck]
if (slowest) {
  const { good, rejected } = slowest
  const states = seconds[rules.bottleneck] ?? noStates()
  const oee = oeeOf({ states, good, rejected }, rules.fullSpeed)
  const share = (value: number | null) => (value === null ? '-' : `${number(value * 100, 1)}%`)
  console.log(
    `\nLine OEE, measured at ${names[rules.bottleneck]}: ${share(oee.value)} = ${share(oee.availability)} availability x ${share(oee.performance)} performance x ${share(oee.quality)} quality`,
  )
}

const shown = stops.filter((stop) => stop.end - stop.start >= minute)
console.log(`\nStops of a minute or more: ${shown.length}`)
for (const stop of shown.slice(0, 40)) {
  const length = `${number((stop.end - stop.start) / 60)} min`
  console.log(
    `  ${clock(stop.start)}  ${names[stop.machine]?.padEnd(wide)}${stateName(stop.state).padEnd(9)}${length.padStart(8)}   ${stop.reason}`,
  )
}
if (shown.length > 40) console.log(`  and ${shown.length - 40} more`)

const balance = materialBalance(line, run)
const raw = template.materials[0]
// With several raw materials there is no single unit to add them up in.
if (raw && line.sources.length === 1) {
  const amount = (pieces: number) => `${number(pieces / raw.pieces, 1)} ${text(raw.unit)}`
  console.log(`\nMaterial, as ${text(raw.name).toLowerCase()}`)
  console.log(`  In:  ${amount(balance.input)} new + ${amount(balance.started)} already in buffers`)
  console.log(
    `  Out: ${amount(balance.good)} good + ${amount(balance.rejected)} rejected + ${amount(balance.inBuffers + balance.inMachines)} still in the line`,
  )
}
console.log(`  ${balance.exact ? 'Every piece accounted for' : 'DOES NOT ADD UP'}`)
console.log(`\nTook ${number(took / 1000, 2)} s\n`)
if (!balance.exact) process.exitCode = 1
