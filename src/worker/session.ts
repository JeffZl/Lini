import { execute } from '@/engine/execute'
import { at, isPlanned, prepareLine, type Line } from '@/engine/line'
import { advance, createRun, createSignal, type Run } from '@/engine/run'
import { nextPlannedTime, nextShiftStart, shiftAt } from '@/engine/shifts'
import type { Command } from '@/model/commands'
import type { Action, Control, Speed } from '@/model/run'
import {
  createMonitor,
  historySince,
  observeChanges,
  observeShift,
  type Monitor,
} from '@/monitoring/history'
import type { SavedRun } from '@/storage/savedRun'
import { findTemplate } from '@/templates'
import { longestCatchUp, type History, type Preview, type Result, type Snapshot } from './messages'

/** One factory being run: the engine, what monitoring has seen, and what the visitor did. */
export interface Session {
  line: Line
  run: Run
  monitor: Monitor
  actions: Action[]
  speed: Speed
  paused: boolean
}

/** A jam needs half a simulated hour to stop the whole line: half a minute at this speed. */
const firstSpeed: Speed = 60

const keptActions = 200
const shownHistory = 24 * 3600

export function findLine(factoryId: string): Line | undefined {
  const template = findTemplate(factoryId)
  return template && prepareLine(template)
}

export function newSession(
  line: Line,
  seed: number,
  today: number,
  crew: Run['crew'] = 'manual',
): Session {
  const startTime = today + Math.min(...line.template.shifts.map(({ start }) => start)) * 60
  return {
    line,
    run: createRun(line, { seed, startTime, crew }),
    monitor: createMonitor(
      line.machines.map(({ template }) => template.id),
      startTime,
      shiftAt(line, startTime).start,
    ),
    actions: [],
    speed: firstSpeed,
    paused: false,
  }
}

export const restoreSession = (line: Line, saved: SavedRun): Session => ({
  line,
  run: saved.run,
  monitor: saved.monitor,
  actions: saved.actions,
  speed: saved.speed,
  paused: saved.paused,
})

/** Simulates some seconds. Returns whether any machine changed state. */
export function step(session: Session, seconds: number): boolean {
  const { line, monitor } = session
  const end = session.run.time + seconds
  let changed = false
  while (session.run.time < end) {
    // Stop at every shift change, to note the counters at exactly that moment.
    const boundary = Math.min(end, nextShiftStart(line, session.run.time))
    const { run, changes } = advance(line, session.run, boundary - session.run.time)
    session.run = run
    observeChanges(monitor, changes)
    observeShift(monitor, shiftAt(line, run.time).start, createSignal(run))
    changed ||= changes.length > 0
  }
  return changed
}

/**
 * Browsers may close a tab before its last save is written. The same save always goes on
 * in the same way, so replaying it up to what the page last showed loses nothing.
 */
export function catchUp(session: Session, seen: { seed: number; time: number }) {
  const missing = seen.time - session.run.time
  if (seen.seed !== session.run.seed || missing <= 0 || missing > longestCatchUp) return
  step(session, missing)
}

/** Simulates a break or a night in one go. */
export const skipIdle = (session: Session) =>
  step(session, nextPlannedTime(session.line, session.run.time) - session.run.time)

export function act(session: Session, command: Command): Result {
  if (session.paused) return { ok: false, reason: 'paused' }
  const { run, result } = execute(session.line, session.run, command)
  if (!result.ok) return result
  const byDemo = ['causeFault', 'cutPower', 'delayMaterial'].includes(command.type)
  session.actions.push({ time: run.time, by: byDemo ? 'simulation' : 'person', command })
  session.actions = session.actions.slice(-keptActions)
  session.run = run
  // Let it take effect now, instead of at the next tick.
  step(session, 1)
  return { ok: true }
}

function controlOf(own: Run['machines'][number]): Control {
  if (own.repairLeft > 0) return 'repairing'
  if (own.brokenBy >= 0) return 'broken'
  return own.stoppedByOperator ? 'stopped' : 'free'
}

export function takeSnapshot(
  { line, run, monitor, speed, paused }: Session,
  tab: Pick<Snapshot, 'readOnly' | 'canContinue' | 'saving'>,
): Snapshot {
  const { time } = run
  const later = (seconds: number) => (seconds > 0 ? time + seconds : null)
  return {
    type: 'snapshot',
    factoryId: run.templateId,
    seed: run.seed,
    time,
    speed,
    paused,
    ...tab,
    shift: shiftAt(line, time),
    resumesAt: isPlanned(line, time) ? null : nextPlannedTime(line, time),
    powerBackAt: later(run.powerOut),
    materialAt: later(run.materialDelayed),
    machines: createSignal(run).machines.map((signal, index) => {
      const own = at(run.machines, index)
      return {
        ...signal,
        good: signal.good - at(monitor.shift.good, index),
        rejected: signal.rejected - at(monitor.shift.rejected, index),
        control: controlOf(own),
        repairedAt: later(own.repairLeft),
      }
    }),
    buffers: run.buffers,
  }
}

export function takeHistory({ run, monitor, actions }: Session): History {
  const since = run.time - shownHistory
  return {
    type: 'history',
    ...historySince(monitor, since),
    actions: actions.filter(({ time }) => time >= since),
  }
}

/** A finished shift with two typical problems, for the card on the start page. */
export function makePreview(line: Line): Preview {
  const session = newSession(line, 1, 0, 'automatic')
  const { start, end } = shiftAt(line, session.run.time)
  const machines = line.template.machines
  const middle = machines[Math.floor(machines.length / 2)]
  const problems = [
    { hour: 1.5, machine: middle, fault: middle?.faults.find(({ kind }) => kind === 'sudden') },
    { hour: 5.5, machine: machines[0], fault: machines[0]?.faults[0] },
  ]
  for (const { hour, machine, fault } of problems) {
    step(session, start + hour * 3600 - session.run.time)
    if (machine && fault) {
      act(session, { type: 'causeFault', machineId: machine.id, faultId: fault.id })
    }
  }
  step(session, end - session.run.time)
  return {
    shift: { ...shiftAt(line, start) },
    machines: historySince(session.monitor, start).machines,
  }
}
