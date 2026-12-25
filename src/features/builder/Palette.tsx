import { PlusIcon } from 'lucide-react'
import { useRef, useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/native-select'
import { useMessage } from '@/lib/useMessage'
import { factoryTypes, generalTypes, type MachineType } from '@/templates/custom'

interface PaletteProps {
  full: boolean
  /** Without a place it goes after the chosen machine. */
  onAdd: (type: MachineType, at?: { clientX: number; clientY: number }) => void
}

/** Machine types to tap, or to drag onto the floor. */
export function Palette({ full, onAdd }: PaletteProps) {
  const { t } = useTranslation()
  const message = useMessage()
  const [group, setGroup] = useState('general')
  const [ghost, setGhost] = useState<{ name: string; x: number; y: number }>()
  const start = useRef<{ x: number; y: number } | undefined>(undefined)
  /** A drag ends with a click as well, which must not add a second machine. */
  const dragged = useRef(false)
  const types = factoryTypes.find(({ factoryId }) => factoryId === group)?.types ?? generalTypes

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    dragged.current = false
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    start.current = { x: event.clientX, y: event.clientY }
  }
  const onPointerMove = (name: string) => (event: PointerEvent) => {
    if (!start.current) return
    const { x, y } = start.current
    if (!dragged.current && Math.hypot(event.clientX - x, event.clientY - y) < 8) return
    dragged.current = true
    setGhost({ name, x: event.clientX, y: event.clientY })
  }
  const stop = () => {
    start.current = undefined
    setGhost(undefined)
  }

  return (
    <section
      aria-label={t('builder.palette')}
      className="bg-card flex flex-col gap-3 rounded-md border p-3"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-base font-semibold">{t('builder.palette')}</h2>
        <NativeSelect
          aria-label={t('builder.paletteFrom')}
          className="w-auto"
          value={group}
          onChange={({ target }) => setGroup(target.value)}
        >
          <option value="general">{t('builder.generalGroup')}</option>
          {factoryTypes.map(({ factoryId, name }) => (
            <option key={factoryId} value={factoryId}>
              {message(name)}
            </option>
          ))}
        </NativeSelect>
      </div>
      {full ? (
        <p>{t('builder.paletteFull')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {types.map((type) => (
            <Button
              key={type.id}
              variant="outline"
              className="touch-none"
              aria-label={t('builder.add', { name: message(type.name) })}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove(message(type.name))}
              onPointerCancel={stop}
              onPointerUp={(event) => {
                if (dragged.current) onAdd(type, event)
                stop()
              }}
              onClick={() => {
                if (!dragged.current) onAdd(type)
                dragged.current = false
              }}
            >
              <PlusIcon aria-hidden />
              {message(type.name)}
            </Button>
          ))}
        </div>
      )}
      {ghost && (
        <div
          aria-hidden
          className="bg-card border-foreground pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-md border px-3 py-2 text-sm font-semibold"
          style={{ left: ghost.x, top: ghost.y }}
        >
          {ghost.name}
        </div>
      )}
    </section>
  )
}
