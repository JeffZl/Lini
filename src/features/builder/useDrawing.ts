import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import {
  checkBlueprint,
  findType,
  inOrder,
  paces,
  type Blueprint,
  type BlueprintMachine,
  type Problem,
} from '@/templates/custom'

const keptSteps = 50
/** Typing a word is one step to undo, not one for each letter. */
const sameStep = 1500

/** Changes with the same tag, shortly after each other, count as one. */
export type Change = (make: (now: Blueprint) => Blueprint, tag?: string) => void

/** A drawing with its earlier versions, so any change can be taken back. */
export function useDrawing(saved: Blueprint) {
  const [steps, setSteps] = useState([saved])
  const [kept, setKept] = useState(saved)
  const last = useRef<{ tag: string | undefined; time: number }>({ tag: undefined, time: 0 })
  const blueprint = steps.at(-1) ?? saved
  const change: Change = (make, tag) => {
    const time = Date.now()
    const continues =
      tag !== undefined && last.current.tag === tag && time - last.current.time < sameStep
    last.current = { tag, time }
    setSteps((before) => {
      const now = before.at(-1) ?? saved
      const next = make(now)
      if (next === now) return before
      const earlier = continues && before.length > 1 ? before.slice(0, -1) : before
      return [...earlier.slice(-keptSteps), next]
    })
  }
  return {
    blueprint,
    change,
    undo: () => {
      last.current = { tag: undefined, time: 0 }
      setSteps((before) => (before.length > 1 ? before.slice(0, -1) : before))
    },
    canUndo: steps.length > 1,
    changed: blueprint !== kept,
    markSaved: () => {
      // Later typing must not replace the saved step.
      last.current = { tag: undefined, time: 0 }
      setKept(blueprint)
    },
  }
}

/** A drawing in words: names, speeds, and what is still wrong with it. */
export function useDrawingText(blueprint: Blueprint) {
  const { t } = useTranslation()
  const message = useMessage()
  const format = useFormat()

  return useMemo(() => {
    const { machines } = blueprint
    const typeName = ({ type }: BlueprintMachine) => message(findType(type)?.name ?? type)
    const nameOf = (machine: BlueprintMachine) => machine.name?.trim() || typeName(machine)
    const nameById = (id: string) => {
      const machine = machines.find((candidate) => candidate.id === id)
      return machine ? nameOf(machine) : id
    }
    const unit = (name: string) => message(`unit.${name}`)
    const digits = (value: number) => (Number.isInteger(value) ? 0 : 1)

    const explain = (problem: Problem) => {
      switch (problem.code) {
        case 'unitMismatch':
          return t('builder.problem.unitMismatch', {
            makes: unit(problem.makes),
            takes: unit(problem.takes),
            next: nameById(problem.next),
          })
        case 'bufferTooSmall': {
          const machine = machines.find(({ id }) => id === problem.machineId)
          const least = `${format.number(problem.least)} ${unit(machine?.makes.unit ?? '')}`
          return t('builder.problem.bufferTooSmall', { least })
        }
        default:
          return t(`builder.problem.${problem.code}`)
      }
    }
    const problems = checkBlueprint(blueprint).map((problem, index) => ({
      key: `${problem.machineId ?? 'line'}-${problem.code}-${index}`,
      machineId: problem.machineId,
      words: explain(problem),
    }))

    const order = problems.length === 0 ? inOrder(machines) : []
    const { bottleneck, finished } = paces(order)
    const last = order.at(-1)
    return {
      problems,
      typeName,
      nameOf,
      nameById,
      unit,
      rate: ({ perHour, makes }: BlueprintMachine) =>
        `${format.number(perHour, digits(perHour))} ${unit(`${makes.unit}sPerHour`)}`,
      pace:
        bottleneck && last
          ? t('builder.pace', {
              machine: nameOf(bottleneck),
              amount: `${format.number(finished, finished < 20 ? 1 : 0)} ${unit(last.makes.unit)}`,
            })
          : undefined,
    }
  }, [blueprint, t, message, format])
}

export type DrawingText = ReturnType<typeof useDrawingText>
