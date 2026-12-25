import { SlidersHorizontalIcon, TvIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { FloorMap } from '@/components/floor/FloorMap'
import { StateRibbon } from '@/components/ribbon/StateRibbon'
import { PageHeading } from '@/components/states/PageHeading'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { ChallengePanel } from '@/features/challenges/ChallengePanel'
import { RunNotices } from '@/features/run/RunNotices'
import type { RunData } from '@/features/run/RunPage'
import { useScreen } from '@/lib/useScreen'
import type { History } from '@/worker/messages'
import { EventList } from './EventList'
import { CurrentOrder } from './CurrentOrder'
import { LineSummary } from './LineSummary'
import { MachinePanel } from './MachinePanel'
import { RunControls } from './RunControls'
import { SimulatorPanel } from './SimulatorPanel'

/** Which stop chain is highlighted: the visitor's choice, or the newest problem. */
type ChainChoice = 'newest' | string | undefined

export function FloorView({ template, live, steady, history, ledger, text }: RunData) {
  const { t } = useTranslation()
  const screen = useScreen()
  const navigate = useNavigate()
  // An alarm links straight to its machine.
  const [address] = useSearchParams()
  const [machineId, setMachineId] = useState(() => address.get('machine') ?? undefined)
  const [chainChoice, setChainChoice] = useState<ChainChoice>('newest')
  const [simulatorOpen, setSimulatorOpen] = useState(false)

  const openTv = () => {
    // Some browsers, such as on iPhones, have no full screen. The page works without it.
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
    void navigate('/tv')
  }

  const chainId = chainChoice === 'newest' ? spreadingChain(history) : chainChoice
  const machineIndex = template.machines.findIndex(({ id }) => id === machineId)
  const machine = template.machines[machineIndex]

  const machinePanel = machine && (
    <MachinePanel
      key={machine.id}
      machine={machine}
      index={machineIndex}
      live={live}
      steady={steady}
      history={history}
      ledger={ledger}
      text={text}
    />
  )
  const simulator = (
    <SimulatorPanel
      key={live.seed}
      template={template}
      live={live}
      inChallenge={ledger.challenge?.over === false}
      onProblem={() => {
        setChainChoice('newest')
        setSimulatorOpen(false)
      }}
      onRestart={() => {
        setChainChoice('newest')
        setSimulatorOpen(false)
        setMachineId(undefined)
      }}
    />
  )

  return (
    <div className="flex flex-col gap-4 max-md:pb-16">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PageHeading title={text.name} />
          <Button variant="outline" onClick={openTv}>
            <TvIcon aria-hidden />
            {t('tv.open')}
          </Button>
        </div>
        <CurrentOrder ledger={ledger} text={text} />
      </div>
      <RunNotices live={live} />
      <ChallengePanel status={ledger.challenge} live={live} />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <RunControls live={live} steady={steady} />
        <LineSummary {...{ template, live, steady, history, ledger, text }} />
      </div>

      <section aria-label={t('floorMap.label')} className="bg-card rounded-md border p-3 lg:p-4">
        <FloorMap
          machines={text.floorMachines(live, steady)}
          buffers={text.floorBuffers(live)}
          selectedId={machineId}
          onSelect={(id) => setMachineId(id === machineId ? undefined : id)}
          paused={live.paused || live.readOnly}
        />
      </section>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="bg-card rounded-md border p-3 lg:p-4">
            <h2 className="mb-3 text-base font-semibold">{t('run.ribbonTitle')}</h2>
            <StateRibbon
              machines={text.ribbon(history)}
              chains={text.chains(history)}
              start={live.shift.start}
              end={live.shift.end}
              now={live.time}
              selectedChainId={chainId}
              onSelectChain={setChainChoice}
            />
          </section>
          <EventList history={history} ledger={ledger} text={text} />
        </div>
        {screen !== 'phone' && (
          <div className="flex flex-col gap-4 max-lg:order-first">
            {screen === 'desktop' && machinePanel && (
              <section className="bg-card rounded-md border p-4">
                <h2 className="mb-3 text-lg font-semibold">{text.machineName(machine.id)}</h2>
                {machinePanel}
              </section>
            )}
            <section className="bg-card rounded-md border p-4">
              <h2 className="text-lg font-semibold">{t('simulator.title')}</h2>
              <p className="text-muted-foreground mb-3">{t('simulator.about')}</p>
              {simulator}
            </section>
          </div>
        )}
      </div>

      {screen === 'phone' && (
        <>
          <Button
            className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10"
            onClick={() => setSimulatorOpen(true)}
          >
            <SlidersHorizontalIcon aria-hidden />
            {t('simulator.open')}
          </Button>
          <Sheet open={simulatorOpen} onOpenChange={setSimulatorOpen}>
            <SheetContent side="bottom" className="max-h-[85svh] overflow-y-auto">
              <SheetHeader className="pr-16 pb-0">
                <SheetTitle>{t('simulator.title')}</SheetTitle>
                <SheetDescription>{t('simulator.about')}</SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-6">{simulator}</div>
            </SheetContent>
          </Sheet>
        </>
      )}

      {screen !== 'desktop' && (
        <Sheet
          open={machine !== undefined}
          onOpenChange={(open) => {
            if (!open) setMachineId(undefined)
          }}
        >
          <SheetContent
            side={screen === 'phone' ? 'bottom' : 'right'}
            className="overflow-y-auto max-md:max-h-[85svh]"
          >
            <SheetHeader className="pr-16 pb-0">
              <SheetTitle>{machine && text.machineName(machine.id)}</SheetTitle>
              <SheetDescription className="sr-only">{t('machine.about')}</SheetDescription>
            </SheetHeader>
            <div className="px-4 pb-6">{machinePanel}</div>
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}

/** The newest problem that is still going on and has reached another machine. */
function spreadingChain({ machines, chains }: History): string | undefined {
  const stops = machines.flatMap(({ segments }) => segments)
  return chains.findLast(({ id }) => {
    const own = stops.filter(({ chainId }) => chainId === id)
    return own.length > 1 && own.some(({ end }) => end === null)
  })?.id
}
