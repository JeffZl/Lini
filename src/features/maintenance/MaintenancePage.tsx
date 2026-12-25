import { WrenchIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useAlarmText } from '@/features/alarms/alarmText'
import { RoleNote } from '@/features/run/RoleMenu'
import { RunPage, type RunData } from '@/features/run/RunPage'
import { useAct } from '@/features/run/useRun'
import { useFormat } from '@/lib/useFormat'
import { cn } from '@/lib/utils'
import type { ServiceState } from '@/model/desk'
import { mayDo } from '@/model/roles'
import type { Ledger, Snapshot } from '@/worker/messages'
import { ReliabilityTable } from './ReliabilityTable'

export function MaintenancePage() {
  const { t } = useTranslation()
  return (
    <RunPage title={t('pages.maintenance.title')}>{(data) => <Maintenance {...data} />}</RunPage>
  )
}

const shownWorks = 20

function Maintenance(data: RunData) {
  const { t } = useTranslation()
  const { ledger, live } = data
  const repairs = repairsNeeded(ledger, live, data.text.machineIds)
  const finished = ledger.works.filter(({ end }) => end !== null).slice(0, shownWorks)

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <RoleNote permission="repair" role={live.role} />
      {live.paused && mayDo(live.role, 'repair') && (
        <p className="text-muted-foreground">{t('refusal.paused')}</p>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t('maintenance.todo')}</h2>
        {repairs.length === 0 ? (
          <p className="text-muted-foreground">{t('maintenance.todoNone')}</p>
        ) : (
          <ul className="bg-card divide-y rounded-md border">
            {repairs.map((alarm) => (
              <Repair key={alarm.id} alarm={alarm} {...data} />
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t('maintenance.services')}</h2>
        <p className="text-muted-foreground max-w-prose">{t('maintenance.about')}</p>
        <ul className="bg-card divide-y rounded-md border">
          {ledger.services.map((service) => (
            <Service key={service.machineId} service={service} {...data} />
          ))}
        </ul>
      </section>

      <ReliabilityTable {...data} />

      {finished.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('maintenance.log')}</h2>
          <ul className="divide-y border-y">
            {finished.map((work) => (
              <FinishedWork key={work.id} work={work} {...data} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

type Alarm = Ledger['alarms'][number]

/**
 * Every open alarm that a technician can do something about. Waiting for material is not
 * the machine's own problem, and after a repair an alarm stays open for a few more minutes.
 */
function repairsNeeded({ alarms, works }: Ledger, live: Snapshot, machineIds: string[]): Alarm[] {
  return alarms.filter(({ machineId, state, symptoms, openedAt }) => {
    if (machineId === null || state === 'resolved') return false
    const own = live.machines[machineIds.indexOf(machineId)]
    if (own?.control === 'broken' || (own?.work && own.work !== 'service')) return true
    const repaired = works.some(
      (work) => work.machineId === machineId && work.end !== null && work.end > openedAt,
    )
    if (own && own.stationsToRepair + own.stationsToStaff > 0) return true
    return (
      own?.control === 'free' &&
      !repaired &&
      symptoms.some(({ kind }) => kind === 'reading' || kind === 'rejects')
    )
  })
}

function Repair({ alarm, live, text }: RunData & { alarm: Alarm }) {
  const { t } = useTranslation()
  const format = useFormat()
  const describe = useAlarmText(text)
  const machineId = alarm.machineId ?? ''
  const own = live.machines[text.machineIds.indexOf(machineId)]
  const { control, stationsToRepair = 0, stationsToStaff = 0 } = own ?? {}
  const staff = control !== 'broken' && stationsToRepair === 0 && stationsToStaff > 0
  return (
    <li className="grid gap-x-6 gap-y-3 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div>
        <h3 className="text-base font-semibold">{describe.title(alarm)}</h3>
        <p className="text-muted-foreground">
          {t('maintenance.since', { time: format.moment(alarm.openedAt, live.time) })}
        </p>
      </div>
      <WorkButton
        machineId={machineId}
        live={live}
        text={text}
        type={staff ? 'staff' : 'repair'}
        label={t(
          staff
            ? 'machine.staff'
            : control === 'broken'
              ? 'machine.repair'
              : stationsToRepair > 0
                ? 'machine.fixStations'
                : 'machine.inspect',
        )}
      />
    </li>
  )
}

function Service({ service, live, text, template }: RunData & { service: ServiceState }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { machineId, ranFor, every, left, urgency } = service
  const minutes = template.machines.find(({ id }) => id === machineId)?.service.minutes ?? 0
  const hours = (seconds: number) => format.number(Math.floor(seconds / 3600))
  return (
    <li className="grid gap-x-6 gap-y-3 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto] md:items-center">
      <div>
        <h3 className="text-base font-semibold">{text.machineName(machineId)}</h3>
        <p className={cn(urgency === 'later' && 'text-muted-foreground')}>
          <span
            className={cn(urgency === 'due' && 'bg-waiting text-on-waiting rounded-sm px-2 py-0.5')}
          >
            {t(left > 0 ? 'maintenance.left' : 'maintenance.due', {
              length: format.length(Math.abs(left)),
            })}
          </span>
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <span className="bg-background border-muted-foreground block h-3 rounded-sm border">
          <span
            className="bg-muted-foreground block h-full"
            style={{ width: `${Math.min(1, ranFor / every) * 100}%` }}
          />
        </span>
        <span className="text-muted-foreground text-xs">
          {t('maintenance.ran', { ran: hours(ranFor), every: hours(every) })}.{' '}
          {t('maintenance.takes', { length: format.minutes(minutes * 60) })}
        </span>
      </div>
      <WorkButton
        machineId={machineId}
        live={live}
        text={text}
        type="maintain"
        label={t('maintenance.start')}
        quiet={urgency === 'later'}
      />
    </li>
  )
}

interface WorkButtonProps extends Pick<RunData, 'live' | 'text'> {
  machineId: string
  type: 'repair' | 'maintain' | 'staff'
  label: string
  quiet?: boolean
}

/** Starts the work, or says when it is finished. */
function WorkButton({ machineId, live, text, type, label, quiet }: WorkButtonProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const { send, problem } = useAct()
  const own = live.machines[text.machineIds.indexOf(machineId)]
  const mine = type === 'maintain' ? own?.work === 'service' : own?.work !== 'service'
  if (own?.work && mine && own.workDoneAt !== null) {
    return (
      <p className="font-medium md:text-right">
        {t(own.work === 'service' ? 'machine.servicing' : 'machine.repairing', {
          time: format.time(own.workDoneAt),
        })}
      </p>
    )
  }
  if (!mayDo(live.role, type === 'staff' ? 'operate' : 'repair')) return null
  return (
    <div className="flex flex-col items-start gap-1 md:items-end">
      <Button
        variant={quiet ? 'outline' : 'default'}
        disabled={
          live.paused ||
          live.readOnly ||
          own?.work !== null ||
          (type === 'maintain' && own.control === 'broken')
        }
        onClick={() => void send({ type: 'command', command: { type, machineId } })}
      >
        <WrenchIcon aria-hidden />
        {label}
        <span className="sr-only"> {text.machineName(machineId)}</span>
      </Button>
      {problem && <p role="alert">{problem}</p>}
    </div>
  )
}

function FinishedWork({ work, live, text }: RunData & { work: Ledger['works'][number] }) {
  const { t } = useTranslation()
  const format = useFormat()
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
      <span className="font-mono">{format.moment(work.start, live.time)}</span>
      <span className="font-medium">{text.machineName(work.machineId)}</span>
      <span>{t(`maintenance.kind.${work.kind}`)}</span>
      <span className="text-muted-foreground">
        {t('alarm.lasted', { length: format.length((work.end ?? 0) - work.start) })}
      </span>
    </li>
  )
}
