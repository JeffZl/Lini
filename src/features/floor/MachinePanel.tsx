import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { StateBadge } from '@/components/floor/StateBadge'
import { Button } from '@/components/ui/button'
import type { MachineTemplate, ReadingTemplate } from '@/templates'
import type { FactoryText } from '@/features/run/factory'
import { RoleNote } from '@/features/run/RoleMenu'
import { useAct } from '@/features/run/useRun'
import { mayDo } from '@/model/roles'
import { cn } from '@/lib/utils'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import type { History, Ledger, MachineSnapshot, Snapshot } from '@/worker/messages'

interface MachinePanelProps {
  machine: MachineTemplate
  index: number
  live: Snapshot
  steady: Snapshot
  history: History
  ledger: Ledger
  text: FactoryText
}

const recentStops = 5

export function MachinePanel(props: MachinePanelProps) {
  const { machine, index, live, steady, history, ledger, text } = props
  const { t } = useTranslation()
  const format = useFormat()
  const now = live.machines[index]
  const numbers = steady.machines[index]
  const segments = history.machines[index]?.segments ?? []
  const current = segments.at(-1)
  if (!now || !numbers) return null

  const service = ledger.services.find(({ machineId }) => machineId === machine.id)
  const good = text.output(index, numbers.good)
  const rejected = text.output(index, numbers.rejected)
  const stops = segments
    .filter(({ chainId }) => chainId)
    .slice(-recentStops)
    .reverse()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <StateBadge state={now.state} />
        {current && (
          <span className="text-muted-foreground">
            {t('machine.since', { time: format.time(current.start) })}
          </span>
        )}
      </div>

      <Actions machine={machine} now={now} live={live} />

      <dl
        className={cn(
          'flex flex-col gap-3',
          (live.paused || live.readOnly) && 'text-muted-foreground',
        )}
      >
        <Row label={t('machine.product')} value={text.productName(now.product)} />
        <Row
          label={t('machine.speed')}
          value={text.rate(machine, now.state === 'running' ? numbers.speed : 0)}
        />
        {machine.stations && (
          <Row
            label={t('machine.stations')}
            value={t('machine.stationsOf', {
              working: machine.stations - now.stationsOut,
              all: machine.stations,
            })}
          />
        )}
        {machine.readings.map((reading, sensor) => (
          <Reading
            key={reading.id}
            reading={reading}
            value={numbers.readings[sensor] ?? reading.normal}
            text={(value) => text.reading(machine, sensor, value)}
          />
        ))}
        <Row label={t('machine.good')} value={`${good.amount} ${good.unit}`} />
        <Row label={t('machine.rejected')} value={`${rejected.amount} ${rejected.unit}`} />
        {service && (
          <Row
            label={t('machine.nextService')}
            value={t(service.left > 0 ? 'maintenance.left' : 'maintenance.due', {
              length: format.length(Math.abs(service.left)),
            })}
          />
        )}
      </dl>

      <div>
        <h3 className="mb-1 font-semibold">{t('machine.recentStops')}</h3>
        {stops.length === 0 ? (
          <p className="text-muted-foreground">{t('machine.noStops')}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {stops.map(({ id, state, start, end }) => (
              <li key={id} className="flex min-h-7 items-center gap-3">
                <span className="font-mono">{format.time(start)}</span>
                <StateBadge state={state} />
                <span className="text-muted-foreground">
                  {end === null ? t('ribbon.ongoing') : format.minutes(end - start)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

interface RowProps {
  label: string
  value: string
  children?: ReactNode
}

const Row = ({ label, value, children }: RowProps) => (
  <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-4">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="font-mono">{value}</dd>
    {children}
  </div>
)

/** A reading with its safety limit, and a line that shows how much room is left. */
function Reading(props: {
  reading: ReadingTemplate
  value: number
  text: (value: number) => string
}) {
  const { t } = useTranslation()
  const message = useMessage()
  const { reading, value, text } = props
  const limit = reading.high ?? reading.low
  const used = limit === undefined ? 0 : (value - reading.normal) / (limit - reading.normal)
  return (
    <Row label={message(reading.name)} value={text(value)}>
      {limit !== undefined && (
        <dd className="col-span-2 mt-1">
          <span className="bg-background border-muted-foreground block h-2 rounded-sm border">
            <span
              className="bg-foreground block h-full"
              style={{ width: `${Math.min(1, Math.max(0, used)) * 100}%` }}
            />
          </span>
          <span className="text-muted-foreground text-xs">
            {t(reading.high === undefined ? 'machine.stopsBelow' : 'machine.stopsAbove', {
              limit: text(limit),
            })}
          </span>
        </dd>
      )}
    </Row>
  )
}

function Actions(props: { machine: MachineTemplate; now: MachineSnapshot; live: Snapshot }) {
  const { machine, now, live } = props
  const { t } = useTranslation()
  const format = useFormat()
  const { send, problem } = useAct()
  const machineId = machine.id
  const disabled = live.paused || live.readOnly
  const canOperate = mayDo(live.role, 'operate')
  const canRepair = mayDo(live.role, 'repair')
  const order = (type: 'start' | 'stop' | 'repair' | 'staff') => () =>
    void send({ type: 'command', command: { type, machineId } })

  return (
    <div className="flex flex-col gap-2">
      {now.workDoneAt !== null ? (
        <p className="font-medium">
          {t(now.work === 'service' ? 'machine.servicing' : 'machine.repairing', {
            time: format.time(now.workDoneAt),
          })}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 empty:hidden">
            {now.control === 'broken' && canRepair && (
              <Button disabled={disabled} onClick={order('repair')}>
                {t('machine.repair')}
              </Button>
            )}
            {now.stationsToStaff > 0 && canOperate && (
              <Button disabled={disabled} onClick={order('staff')}>
                {t('machine.staff')}
              </Button>
            )}
            {now.control !== 'broken' && now.stationsToRepair > 0 && canRepair && (
              <Button disabled={disabled} onClick={order('repair')}>
                {t('machine.fixStations')}
              </Button>
            )}
            {now.control === 'stopped' && canOperate && (
              <Button disabled={disabled} onClick={order('start')}>
                {t('machine.start')}
              </Button>
            )}
            {now.control === 'free' && canOperate && (
              <Button variant="outline" disabled={disabled} onClick={order('stop')}>
                {t('machine.stop')}
              </Button>
            )}
            {now.control === 'free' && now.stationsToRepair === 0 && canRepair && (
              <Button variant="outline" disabled={disabled} onClick={order('repair')}>
                {t('machine.inspect')}
              </Button>
            )}
          </div>
          {now.stationsOut > now.stationsToRepair + now.stationsToStaff && (
            <p className="font-medium">{t('machine.stationsBusy')}</p>
          )}
          <RoleNote
            permission={now.control === 'broken' || now.stationsToRepair > 0 ? 'repair' : 'operate'}
            role={live.role}
          />
        </>
      )}
      {live.paused && <p className="text-muted-foreground">{t('refusal.paused')}</p>}
      {problem && !live.paused && <p role="alert">{problem}</p>}
    </div>
  )
}
