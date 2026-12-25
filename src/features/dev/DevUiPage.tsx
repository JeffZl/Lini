import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { FloorMap } from '@/components/floor/FloorMap'
import { StateBadge } from '@/components/floor/StateBadge'
import { StateRibbon } from '@/components/ribbon/StateRibbon'
import { Notice } from '@/components/states/Notice'
import { PageHeading } from '@/components/states/PageHeading'
import { PageLoading } from '@/components/states/PageLoading'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/lib/useFormat'
import { machineStates, type MachineState } from '@/model/state'
import {
  bufferLevelAt,
  buffers,
  extruderTemperatureAt,
  machineIds,
  moments,
  sampleChains,
  sampleNow,
  segmentsOf,
  shiftEnd,
  shiftStart,
  stateAt,
  type MachineId,
} from './sampleShift'

/** Development only: every visual building block with fixed sample data. */
export function DevUiPage() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-1">
        <PageHeading title={t('dev.title')} />
        <p className="text-muted-foreground text-base">{t('dev.intro')}</p>
      </div>
      <FloorSample />
      <StatesSample />
      <Section title={t('dev.controls')}>
        <div className="flex flex-wrap gap-3">
          <Button>{t('dev.primary')}</Button>
          <Button variant="outline">{t('dev.secondary')}</Button>
          <Button variant="ghost">{t('dev.quiet')}</Button>
          <Button disabled>{t('dev.disabled')}</Button>
        </div>
      </Section>
      <PageStatesSample />
      <TypeSample />
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function useSampleMachine() {
  const { t } = useTranslation()
  const format = useFormat()
  return (id: MachineId, state: MachineState, temperature: number) => {
    const on = state === 'running' ? 1 : 0
    const details = {
      extruder: {
        rate: t('sample.unit.kgPerHour', { value: format.number(182 * on) }),
        reading: {
          label: t('sample.reading.temperature'),
          value: t('sample.unit.celsius', { value: format.number(temperature) }),
        },
      },
      printer: {
        rate: t('sample.unit.metresPerMinute', { value: format.number(120 * on) }),
        reading: {
          label: t('sample.reading.tension'),
          value: t('sample.unit.newton', { value: format.number(84 * on) }),
        },
      },
      cutter: {
        rate: t('sample.unit.bagsPerMinute', { value: format.number(410 * on) }),
        reading: {
          label: t('sample.reading.temperature'),
          value: t('sample.unit.celsius', { value: format.number(143) }),
        },
      },
      packer: {
        rate: t('sample.unit.packsPerHour', { value: format.number(245 * on) }),
        reading: {
          label: t('sample.reading.power'),
          value: t('sample.unit.kilowatt', { value: format.number(on ? 3.2 : 0.4, 1) }),
        },
      },
    }[id]
    return { id, name: t(`sample.machine.${id}`), state, ...details }
  }
}

function FloorSample() {
  const { t } = useTranslation()
  const format = useFormat()
  const sampleMachine = useSampleMachine()
  const [time, setTime] = useState(moments.cutter)
  const [paused, setPaused] = useState(false)
  const [machineId, setMachineId] = useState<string>()
  const [chainId, setChainId] = useState<string | undefined>('jam')

  const jumps = [
    { key: 'normal', chain: undefined },
    { key: 'extruder', chain: 'overheat' },
    { key: 'cutter', chain: 'jam' },
  ] as const

  return (
    <Section title={t('dev.floor')}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-2xl font-medium">{format.time(time)}</span>
        <Button variant="outline" aria-pressed={paused} onClick={() => setPaused(!paused)}>
          {paused ? t('dev.resume') : t('dev.pause')}
        </Button>
        {paused && <span className="text-base font-semibold">{t('dev.paused')}</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {jumps.map(({ key, chain }) => (
          <Button
            key={key}
            variant={time === moments[key] ? 'default' : 'outline'}
            aria-pressed={time === moments[key]}
            onClick={() => {
              setTime(moments[key])
              setChainId(chain)
            }}
          >
            {t(`dev.jumps.${key}`)}
          </Button>
        ))}
      </div>
      <label className="flex max-w-xl flex-col gap-1">
        <span className="text-muted-foreground">{t('dev.time')}</span>
        <input
          type="range"
          className="accent-foreground h-11 w-full"
          min={shiftStart}
          max={sampleNow}
          step={60}
          value={time}
          aria-valuetext={format.time(time)}
          onChange={(event) => setTime(event.target.valueAsNumber)}
        />
      </label>

      <div className="bg-card rounded-md border p-3 lg:p-4">
        <FloorMap
          machines={machineIds.map((id) =>
            sampleMachine(id, stateAt(id, time), extruderTemperatureAt(time)),
          )}
          buffers={buffers.map(({ id, capacity }) => ({
            id,
            capacity,
            level: bufferLevelAt(id, time),
            name: t(`sample.buffer.${id}`),
            unit: id === 'bags' ? t('sample.unit.thousandBags') : t('sample.unit.rolls'),
          }))}
          selectedId={machineId}
          onSelect={(id) => setMachineId(id === machineId ? undefined : id)}
          paused={paused}
        />
      </div>
      <div className="bg-card rounded-md border p-3 lg:p-4">
        <StateRibbon
          machines={machineIds.map((id) => ({
            id,
            name: t(`sample.machine.${id}`),
            segments: segmentsOf[id],
          }))}
          chains={sampleChains.map((chain) => ({
            ...chain,
            reason: t(`sample.reason.${chain.reason}`),
          }))}
          start={shiftStart}
          end={shiftEnd}
          now={time}
          selectedChainId={chainId}
          onSelectChain={setChainId}
        />
      </div>
    </Section>
  )
}

function StatesSample() {
  const { t } = useTranslation()
  const sampleMachine = useSampleMachine()
  return (
    <Section title={t('dev.states')}>
      <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
        {machineStates.map((state) => (
          <li key={state} className="flex flex-col gap-2">
            <FloorMap machines={[sampleMachine('extruder', state, 188)]} buffers={[]} />
            <StateBadge state={state} />
            <p className="text-muted-foreground">{t(`state.meaning.${state}`)}</p>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function PageStatesSample() {
  const { t } = useTranslation()
  return (
    <Section title={t('dev.pageStates')}>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">{t('dev.loading')}</h3>
          <PageLoading />
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">{t('dev.empty')}</h3>
          <Notice title={t('dev.emptyTitle')} detail={t('dev.emptyDetail')} />
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">{t('dev.error')}</h3>
          <Notice
            kind="error"
            title={t('dev.errorTitle')}
            detail={t('dev.errorDetail')}
            action={<Button variant="outline">{t('dev.retry')}</Button>}
          />
        </div>
      </div>
    </Section>
  )
}

const sizes = [
  { px: 40, className: 'text-2xl font-medium' },
  { px: 28, className: 'text-xl font-semibold' },
  { px: 20, className: 'text-lg' },
  { px: 16, className: 'text-base' },
  { px: 14, className: 'text-sm' },
  { px: 12, className: 'text-xs' },
] as const

function TypeSample() {
  const { t } = useTranslation()
  const format = useFormat()
  return (
    <Section title={t('dev.type')}>
      <dl className="flex flex-col gap-3">
        {sizes.map(({ px, className }) => (
          <div key={px} className="flex items-baseline gap-4">
            <dt className="text-muted-foreground w-6 shrink-0 font-mono text-xs">{px}</dt>
            <dd className={className}>
              {px === 40 ? (
                <span className="font-mono">{format.number(18420)}</span>
              ) : (
                t('dev.typeSample')
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}
