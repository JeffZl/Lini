import { LayoutGridIcon, PlayIcon, SaveIcon, Trash2Icon, Undo2Icon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useBlocker, useNavigate, useParams } from 'react-router'
import { Notice } from '@/components/states/Notice'
import { PageHeading } from '@/components/states/PageHeading'
import { PageLoading } from '@/components/states/PageLoading'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { deleteFactory, leaveRun, loadHome, openRun, saveFactory } from '@/features/run/client'
import { useScreen } from '@/lib/useScreen'
import { limits, tidy, type Blueprint, type MachineType } from '@/templates/custom'
import { BuilderFloor, cell } from './BuilderFloor'
import { addMachine, changeMachine, connect, machineSize, removeMachine } from './edit'
import { FactoryForm } from './FactoryForm'
import { MachineForm } from './MachineForm'
import { Palette } from './Palette'
import { ProblemList } from './ProblemList'
import { ShareDialog } from './ShareDialog'
import { SureDialog } from './SureDialog'
import { useDrawing, useDrawingText } from './useDrawing'

/** Finds the factory first. The editor itself begins with a drawing. */
export function EditorPage() {
  const { t } = useTranslation()
  const { id } = useParams()
  const [found, setFound] = useState<{ blueprint: Blueprint | undefined; hasRun: boolean }>()

  useEffect(() => {
    leaveRun()
    let wanted = true
    void loadHome().then(({ custom, saves }) => {
      if (!wanted) return
      setFound({
        blueprint: custom.find((blueprint) => blueprint.id === id),
        hasRun: saves.some(({ factoryId }) => factoryId === id),
      })
    })
    return () => {
      wanted = false
    }
  }, [id])

  if (!found) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeading title={t('pages.builder.title')} />
        <PageLoading />
      </div>
    )
  }
  if (!found.blueprint) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeading title={t('pages.builder.title')} />
        <Notice
          title={t('builder.notFound')}
          detail={t('builder.notFoundDetail')}
          action={
            <Button asChild>
              <Link to="/builder">{t('builder.back')}</Link>
            </Button>
          }
        />
      </div>
    )
  }
  return <Editor key={found.blueprint.id} saved={found.blueprint} hasRun={found.hasRun} />
}

function Editor({ saved, hasRun }: { saved: Blueprint; hasRun: boolean }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const screen = useScreen()
  const isPhone = screen === 'phone'
  const drawing = useDrawing(saved)
  const { blueprint, change, changed } = drawing
  const text = useDrawingText(blueprint)
  const [selectedId, setSelectedId] = useState<string>()
  const [deleting, setDeleting] = useState(false)
  const [refused, setRefused] = useState<string>()
  const [savedOnce, setSavedOnce] = useState(false)
  const floor = useRef<SVGSVGElement>(null)
  /** Running or deleting it leaves on purpose. */
  const leaving = useRef(false)

  const selected = blueprint.machines.find(({ id }) => id === selectedId)
  const blocker = useBlocker(() => changed && !leaving.current)
  useEffect(() => {
    if (!changed) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  const save = async () => {
    const result = await saveFactory(blueprint)
    setRefused(result.ok ? undefined : t(`refusal.${result.reason}`))
    // Without storage the worker still holds it, so it can be run.
    const kept = result.ok || result.reason === 'notStored'
    if (kept) {
      drawing.markSaved()
      setSavedOnce(true)
    }
    return kept
  }
  const run = async () => {
    if (changed && !(await save())) return
    leaving.current = true
    void openRun(blueprint.id, 'new')
    void navigate('/floor')
  }
  const add = (type: MachineType, at?: { clientX: number; clientY: number }) => {
    const box = floor.current?.getBoundingClientRect()
    const place = at &&
      box && {
        x: (at.clientX - box.left) / cell - machineSize.width / 2,
        y: (at.clientY - box.top) / cell - machineSize.height / 2,
      }
    const outside =
      at && document.elementFromPoint(at.clientX, at.clientY)?.closest('svg') !== floor.current
    if (outside) return
    const added = addMachine(blueprint, type, { ...(place && { place }), after: selectedId })
    change(() => added.blueprint)
    // On a tablet its settings would slide over the floor after every machine.
    if (screen === 'desktop') setSelectedId(added.id)
  }

  const ready = text.problems.length === 0
  const type = selected && t('builder.form.kind', { name: text.typeName(selected) })
  const machineForm = selected && (
    <MachineForm
      key={selected.id}
      machine={selected}
      blueprint={blueprint}
      text={text}
      change={change}
      onClose={() => setSelectedId(undefined)}
    />
  )

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <PageHeading title={blueprint.name.trim() || t('builder.newName')} />
        <p className="text-muted-foreground max-w-prose">
          {t(isPhone ? 'builder.phone' : 'builder.floorHelp')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={!ready} onClick={() => void run()}>
          <PlayIcon aria-hidden />
          {t('builder.run')}
        </Button>
        {!isPhone && (
          <>
            <Button variant="outline" disabled={!changed} onClick={() => void save()}>
              <SaveIcon aria-hidden />
              {t(!changed && savedOnce ? 'builder.saved' : 'builder.save')}
            </Button>
            <Button variant="outline" disabled={!drawing.canUndo} onClick={drawing.undo}>
              <Undo2Icon aria-hidden />
              {t('builder.undo')}
            </Button>
            <Button
              variant="outline"
              disabled={blueprint.machines.length < 2}
              onClick={() => change((now) => ({ ...now, machines: tidy(now.machines) }))}
            >
              <LayoutGridIcon aria-hidden />
              {t('builder.tidy')}
            </Button>
          </>
        )}
        <ShareDialog blueprint={blueprint} />
        <Button variant="ghost" onClick={() => setDeleting(true)}>
          <Trash2Icon aria-hidden />
          {t('builder.delete')}
        </Button>
      </div>
      {refused && <p role="alert">{refused}</p>}
      {changed && hasRun && <p className="text-muted-foreground">{t('builder.runRestarts')}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {!isPhone && <Palette full={blueprint.machines.length >= limits.machines} onAdd={add} />}
          {blueprint.machines.length === 0 && !isPhone && (
            <p className="text-base">{t('builder.floorEmpty')}</p>
          )}
          <BuilderFloor
            blueprint={blueprint}
            text={text}
            floorRef={floor}
            {...(!isPhone && {
              selectedId,
              onSelect: setSelectedId,
              actions: {
                onMove: (id: string, x: number, y: number) =>
                  change((now) => changeMachine(now, id, { x, y })),
                onConnect: (from: string, to: string) => change((now) => connect(now, from, to)),
                onRemove: (id: string) => {
                  change((now) => removeMachine(now, id))
                  setSelectedId(undefined)
                },
              },
            })}
          />
          <ProblemList text={text} {...(!isPhone && { onSelect: setSelectedId })} />
        </div>
        {!isPhone && (
          <section className="bg-card flex flex-col gap-4 rounded-md border p-4">
            {selected && screen === 'desktop' ? (
              <>
                <div>
                  <h2 className="text-lg font-semibold break-words">{text.nameOf(selected)}</h2>
                  <p className="text-muted-foreground">{type}</p>
                </div>
                {machineForm}
              </>
            ) : (
              <FactoryForm blueprint={blueprint} change={change} />
            )}
          </section>
        )}
      </div>
      {screen === 'tablet' && (
        <Sheet
          open={selected !== undefined}
          onOpenChange={(open) => {
            if (!open) setSelectedId(undefined)
          }}
        >
          <SheetContent side="right" className="overflow-y-auto">
            <SheetHeader className="pr-16 pb-0">
              <SheetTitle className="break-words">{selected && text.nameOf(selected)}</SheetTitle>
              <SheetDescription>{type}</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">{machineForm}</div>
          </SheetContent>
        </Sheet>
      )}

      <SureDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title={t('builder.deleteSure', { name: saved.name })}
        detail={t('builder.deleteDetail')}
      >
        <Button
          onClick={() => {
            leaving.current = true
            void deleteFactory(blueprint.id).then(() => navigate('/'))
          }}
        >
          {t('builder.delete')}
        </Button>
        <Button variant="outline" onClick={() => setDeleting(false)}>
          {t('common.cancel')}
        </Button>
      </SureDialog>
      <SureDialog
        open={blocker.state === 'blocked'}
        onClose={() => blocker.reset?.()}
        title={t('builder.leaveSure')}
        detail={t('builder.leaveDetail')}
      >
        <Button onClick={() => blocker.reset?.()}>{t('builder.leaveStay')}</Button>
        <Button variant="outline" onClick={() => blocker.proceed?.()}>
          {t('builder.leaveDrop')}
        </Button>
      </SureDialog>
    </div>
  )
}
