import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useElementWidth } from '@/lib/useElementWidth'
import { cn } from '@/lib/utils'
import { measureWith, useFontLoads, wrapText } from '@/lib/wrapText'
import type { Blueprint, BlueprintMachine } from '@/templates/custom'
import { machineSize, placeAt } from './edit'
import type { DrawingText } from './useDrawing'

/** Pixels in one step of the grid. */
export const cell = 12
const width = machineSize.width * cell
const height = machineSize.height * cell
const nameFont = '600 14px Barlow, "Noto Sans SC Variable", system-ui, sans-serif'
const smallFont = '12px Barlow, "Noto Sans SC Variable", system-ui, sans-serif'
/** A shorter movement is a tap by an unsteady finger. */
const slack = 5

interface Actions {
  onMove: (id: string, x: number, y: number) => void
  onConnect: (from: string, to: string) => void
  onRemove: (id: string) => void
}

interface BuilderFloorProps {
  blueprint: Blueprint
  text: DrawingText
  selectedId?: string | undefined
  onSelect?: (id: string | undefined) => void
  /** Left out where the drawing can only be looked at. */
  actions?: Actions
  floorRef?: RefObject<SVGSVGElement | null>
}

interface Drag {
  kind: 'move' | 'connect'
  id: string
  startX: number
  startY: number
  x: number
  y: number
  moved: boolean
}

/** The floor of a drawn factory, with machines that can be dragged and connected. */
export function BuilderFloor(props: BuilderFloorProps) {
  const { blueprint, text, selectedId, onSelect, actions, floorRef } = props
  const { t } = useTranslation()
  const patternId = useId()
  const [ref, available] = useElementWidth()
  const own = useRef<SVGSVGElement>(null)
  const floor = floorRef ?? own
  const [drag, setDrag] = useState<Drag>()
  const [linkFrom, setLinkFrom] = useState<string>()
  useFontLoads()

  const { machines } = blueprint
  const linking = machines.find(({ id }) => id === linkFrom)

  /** Where a machine is now, also while it is being dragged. */
  const placeOf = (machine: BlueprintMachine) =>
    drag?.kind === 'move' && drag.moved && drag.id === machine.id
      ? placeAt(
          machine.x + (drag.x - drag.startX) / cell,
          machine.y + (drag.y - drag.startY) / cell,
        )
      : machine

  const point = (event: PointerEvent) => {
    const box = floor.current?.getBoundingClientRect()
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) }
  }
  const begin = (kind: Drag['kind'], id: string) => (event: PointerEvent<SVGGElement>) => {
    if (!actions || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const { x, y } = point(event)
    setDrag({ kind, id, startX: x, startY: y, x, y, moved: false })
  }
  const move = (event: PointerEvent) => {
    if (!drag) return
    const { x, y } = point(event)
    const moved = drag.moved || Math.hypot(x - drag.startX, y - drag.startY) > slack
    setDrag({ ...drag, x, y, moved })
  }
  const end = () => {
    if (!drag) return
    setDrag(undefined)
    if (!drag.moved) {
      if (drag.kind === 'move') choose(drag.id)
      else setLinkFrom(linkFrom === drag.id ? undefined : drag.id)
      return
    }
    const machine = machines.find(({ id }) => id === drag.id)
    if (drag.kind === 'move' && machine) {
      const { x, y } = placeOf(machine)
      actions?.onMove(drag.id, x, y)
      return
    }
    const target = machines.find(
      ({ x, y }) =>
        drag.x >= x * cell - 12 &&
        drag.x <= x * cell + width &&
        drag.y >= y * cell &&
        drag.y <= y * cell + height,
    )
    if (target) actions?.onConnect(drag.id, target.id)
  }

  const choose = (id: string) => {
    if (linkFrom !== undefined) {
      if (id !== linkFrom) actions?.onConnect(linkFrom, id)
      setLinkFrom(undefined)
      return
    }
    onSelect?.(id === selectedId ? undefined : id)
  }

  const onKeyDown = (machine: BlueprintMachine) => (event: KeyboardEvent) => {
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }
    const step = steps[event.key]
    if (event.key === 'Enter' || event.key === ' ') choose(machine.id)
    else if (event.key === 'Delete' && actions) actions.onRemove(machine.id)
    else if (event.key === 'Escape') setLinkFrom(undefined)
    else if (step && actions) {
      const { x, y } = placeAt(machine.x + step[0], machine.y + step[1])
      actions.onMove(machine.id, x, y)
    } else return
    event.preventDefault()
  }

  const right = Math.max(0, ...machines.map(({ x }) => x + machineSize.width + 3)) * cell
  const bottom =
    Math.max(...machines.map(({ y }) => y + machineSize.height + 5), actions ? 34 : 0) * cell
  const problemOf = (id: string) => text.problems.find(({ machineId }) => machineId === id)?.words
  const ending =
    drag?.kind === 'connect' && drag.moved ? machines.find(({ id }) => id === drag.id) : undefined

  return (
    <div className="flex flex-col gap-2">
      {linking && (
        <p role="status" className="flex flex-wrap items-center gap-3">
          {t('builder.linking', { machine: text.nameOf(linking) })}
          <Button variant="outline" onClick={() => setLinkFrom(undefined)}>
            {t('builder.stopLinking')}
          </Button>
        </p>
      )}
      <div
        ref={ref}
        className="bg-card max-h-[70svh] overflow-auto rounded-md border"
        role="region"
        aria-label={t('builder.floor')}
        tabIndex={0}
      >
        {available > 0 && (
          <svg
            ref={floor}
            width={Math.max(available, right)}
            height={bottom}
            className="block select-none"
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={() => setDrag(undefined)}
          >
            <defs>
              <pattern
                id={patternId}
                width={cell * 2}
                height={cell * 2}
                patternUnits="userSpaceOnUse"
              >
                <circle cx={1} cy={1} r={1} className="fill-border" />
              </pattern>
            </defs>
            {actions && (
              <rect
                width="100%"
                height="100%"
                fill={`url(#${patternId})`}
                onClick={() => {
                  onSelect?.(undefined)
                  setLinkFrom(undefined)
                }}
              />
            )}

            {machines.map((machine) => {
              const next = machines.find(({ id }) => id === machine.to?.machine)
              if (!next) return null
              const from = placeOf(machine)
              const goal = placeOf(next)
              const share = ((machine.to?.input ?? 0) + 1) / (next.takes.length + 1)
              return (
                <path
                  key={machine.id}
                  d={curve(
                    from.x * cell + width,
                    from.y * cell + height / 2,
                    goal.x * cell,
                    goal.y * cell + height * share,
                  )}
                  className={cn(
                    'fill-none',
                    machine.id === selectedId ? 'stroke-foreground' : 'stroke-muted-foreground',
                  )}
                  strokeWidth={machine.id === selectedId ? 3 : 2}
                  strokeDasharray={problemOf(machine.id) ? '5 4' : undefined}
                />
              )
            })}
            {ending && drag && (
              <path
                d={curve(ending.x * cell + width, ending.y * cell + height / 2, drag.x, drag.y)}
                className="stroke-foreground fill-none"
                strokeWidth={2}
                strokeDasharray="5 4"
              />
            )}

            {machines.map((machine) => {
              const { x, y } = placeOf(machine)
              return (
                <Machine
                  key={machine.id}
                  x={x * cell}
                  y={y * cell}
                  name={text.nameOf(machine)}
                  rate={text.rate(machine)}
                  problem={problemOf(machine.id)}
                  selected={machine.id === selectedId}
                  movable={actions !== undefined}
                  onPointerDown={begin('move', machine.id)}
                  onKeyDown={onKeyDown(machine)}
                  pressable={onSelect !== undefined}
                />
              )
            })}

            {/* Last, so that they are on top of machines nearby. */}
            {actions &&
              machines.map((machine) => {
                const { x, y } = placeOf(machine)
                return (
                  <g
                    key={machine.id}
                    role="button"
                    tabIndex={0}
                    aria-label={t('builder.connect', { machine: text.nameOf(machine) })}
                    aria-pressed={linkFrom === machine.id}
                    className="group cursor-crosshair touch-none outline-none"
                    onPointerDown={begin('connect', machine.id)}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter' && event.key !== ' ') return
                      event.preventDefault()
                      setLinkFrom(linkFrom === machine.id ? undefined : machine.id)
                    }}
                  >
                    <circle
                      cx={x * cell + width + 6}
                      cy={y * cell + height / 2}
                      r={22.5}
                      className="fill-transparent"
                    />
                    <circle
                      cx={x * cell + width}
                      cy={y * cell + height / 2}
                      r={7}
                      strokeWidth={2}
                      className={cn(
                        'stroke-foreground group-focus-visible:fill-foreground',
                        linkFrom === machine.id ? 'fill-foreground' : 'fill-card',
                      )}
                    />
                  </g>
                )
              })}
          </svg>
        )}
      </div>
    </div>
  )
}

/** A connection that leaves to the right and arrives from the left. */
function curve(x1: number, y1: number, x2: number, y2: number) {
  const bend = Math.max(16, Math.abs(x2 - x1) / 2)
  return `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`
}

interface MachineProps {
  x: number
  y: number
  name: string
  rate: string
  problem: string | undefined
  selected: boolean
  movable: boolean
  pressable: boolean
  onPointerDown: (event: PointerEvent<SVGGElement>) => void
  onKeyDown: (event: KeyboardEvent) => void
}

function Machine(props: MachineProps) {
  const { x, y, name, rate, problem, selected, movable, pressable } = props
  const { t } = useTranslation()
  const [title] = wrapText(name, width - 28, 1, measureWith(nameFont))
  const lines = problem ? wrapText(problem, width + 14, 4, measureWith(smallFont)) : []
  const interactive = pressable
    ? {
        role: 'button',
        tabIndex: 0,
        'aria-pressed': selected,
        onPointerDown: props.onPointerDown,
        onKeyDown: props.onKeyDown,
      }
    : { role: 'img' }
  return (
    <>
      <g
        {...interactive}
        aria-label={
          problem
            ? t('builder.machineProblem', { name, rate, problem })
            : t('builder.machine', { name, rate })
        }
        className={cn('group outline-none', movable && 'cursor-grab touch-none')}
      >
        <rect
          x={x - 3.5}
          y={y - 3.5}
          width={width + 7}
          height={height + 7}
          rx={7}
          strokeWidth={2}
          className={cn(
            'fill-none group-focus-visible:stroke-foreground',
            selected ? 'stroke-foreground' : 'stroke-transparent',
          )}
        />
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={4}
          strokeWidth={1.5}
          className={
            problem ? 'fill-waiting stroke-foreground' : 'fill-card stroke-muted-foreground'
          }
        />
        <text
          x={x + 10}
          y={y + 25}
          className={cn('text-sm font-semibold', problem ? 'fill-on-waiting' : 'fill-foreground')}
        >
          {`${title} `}
        </text>
        <text
          x={x + 10}
          y={y + 45}
          className={cn('text-xs', problem ? 'fill-on-waiting' : 'fill-muted-foreground')}
        >
          {`${rate} `}
        </text>
      </g>
      {/* Its words are in the label of the button, which has to match what is written on it. */}
      {lines.length > 0 && (
        <text
          aria-hidden
          strokeWidth={4}
          className="fill-foreground stroke-card text-xs [paint-order:stroke]"
        >
          {lines.map((line, index) => (
            <tspan key={index} x={x} y={y + height + 15 + index * 14}>
              {`${line} `}
            </tspan>
          ))}
        </text>
      )}
    </>
  )
}
