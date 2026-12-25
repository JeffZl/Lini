import type { Command, CommandResult, Refusal } from '@/model/commands'
import { breakDown, stopsStation } from './faults'
import { at, type Line } from './line'
import { faultToRepair, startRepair, startService } from './repair'
import type { Run } from './run'
import { fixStations, stopStation } from './stations'

const refuse = (reason: Refusal) => ({ ok: false, reason }) as const

/** Carries out a command, or refuses it with a reason. The given run is not changed. */
export function execute(
  line: Line,
  before: Run,
  command: Command,
): { run: Run; result: CommandResult } {
  const run = structuredClone(before)
  const result = apply(line, run, command)
  return { run: result.ok ? run : before, result }
}

function apply(line: Line, run: Run, command: Command): CommandResult {
  if (command.type === 'cutPower' || command.type === 'delayMaterial') {
    const { seconds } = command
    if (!Number.isInteger(seconds) || seconds < 1) return refuse('invalidDuration')
    if (command.type === 'cutPower') {
      if (run.powerOut > 0) return refuse('powerAlreadyOut')
      run.powerOut = seconds
    } else {
      if (run.materialDelayed > 0) return refuse('materialAlreadyDelayed')
      run.materialDelayed = seconds
    }
    return { ok: true }
  }

  const index = line.machines.findIndex(({ template }) => template.id === command.machineId)
  if (index < 0) return refuse('unknownMachine')
  const machine = at(line.machines, index)
  const own = at(run.machines, index)
  const broken = own.brokenBy >= 0

  switch (command.type) {
    case 'stop':
      if (broken || own.stoppedByOperator) return refuse('alreadyStopped')
      own.stoppedByOperator = true
      return { ok: true }

    case 'start':
      if (broken) return refuse('needsRepair')
      if (!own.stoppedByOperator) return refuse('notStopped')
      own.stoppedByOperator = false
      return { ok: true }

    case 'repair':
      if (own.repairLeft > 0) return refuse('repairInProgress')
      if (!broken && fixStations(machine, own, false)) return { ok: true }
      if (faultToRepair(own) < 0) return refuse('nothingToRepair')
      startRepair(machine, own)
      return { ok: true }

    case 'staff':
      return fixStations(machine, own, true) ? { ok: true } : refuse('nobodyMissing')

    case 'maintain':
      if (broken) return refuse('needsRepair')
      if (own.repairLeft > 0) return refuse('repairInProgress')
      startService(machine, own)
      return { ok: true }

    case 'reject': {
      const { defectId, pieces } = command
      const defect = machine.template.defects.findIndex(({ id }) => id === defectId)
      if (defect < 0) return refuse('unknownDefect')
      if (!Number.isInteger(pieces) || pieces < 1) return refuse('invalidPieces')
      // Finished products have left the line, so nothing can be taken back from those.
      const level = run.buffers[index] ?? 0
      if (pieces > Math.min(level, own.good)) return refuse('notEnoughPieces')
      run.buffers[index] = level - pieces
      own.good -= pieces
      own.rejected += pieces
      own.defects[defect] = at(own.defects, defect) + pieces
      return { ok: true }
    }

    case 'causeFault': {
      const faultIndex = machine.faults.findIndex(({ template }) => template.id === command.faultId)
      if (faultIndex < 0) return refuse('unknownFault')
      const fault = at(machine.faults, faultIndex)
      const progress = at(own.faults, faultIndex)
      if (own.repairLeft > 0) return refuse('repairInProgress')
      if (broken || progress.active) return refuse('alreadyFaulty')
      if (stopsStation(fault)) {
        if (own.out.length >= machine.stations) return refuse('alreadyFaulty')
        stopStation(machine, own, faultIndex)
        return { ok: true }
      }
      progress.left = 0
      if (fault.kind === 'drift') {
        progress.active = true
        progress.hurried = true
      } else {
        breakDown(own, faultIndex)
      }
      return { ok: true }
    }
  }
}
