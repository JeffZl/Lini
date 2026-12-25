import { BellRingIcon, CheckIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Notice } from '@/components/states/Notice'
import { Button } from '@/components/ui/button'
import { RunPage, type RunData } from '@/features/run/RunPage'
import { useAct } from '@/features/run/useRun'
import { useFormat } from '@/lib/useFormat'
import { cn } from '@/lib/utils'
import type { Ledger } from '@/worker/messages'
import { useAlarmText } from './alarmText'

type Alarm = Ledger['alarms'][number]

export function AlarmsPage() {
  const { t } = useTranslation()
  return <RunPage title={t('pages.alarms.title')}>{(data) => <Alarms {...data} />}</RunPage>
}

const shownResolved = 20

/** Critical before warning, and what nobody has seen yet before the rest. */
const urgency = ({ level, state }: Alarm) =>
  (level === 'critical' ? 2 : 0) + (state === 'active' ? 1 : 0)

function Alarms(data: RunData) {
  const { t } = useTranslation()
  const { alarms } = data.ledger
  const open = alarms
    .filter(({ state }) => state !== 'resolved')
    .sort((a, b) => urgency(b) - urgency(a))
  const resolved = alarms.filter(({ state }) => state === 'resolved').slice(0, shownResolved)

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t('alarm.open', { value: open.length })}</h2>
        {open.length === 0 ? (
          <Notice title={t('alarm.none.title')} detail={t('alarm.none.detail')} />
        ) : (
          <ul className="bg-card divide-y rounded-md border">
            {open.map((alarm) => (
              <OpenAlarm key={alarm.id} alarm={alarm} {...data} />
            ))}
          </ul>
        )}
      </section>
      {resolved.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('alarm.resolved')}</h2>
          <ul className="divide-y border-y">
            {resolved.map((alarm) => (
              <ResolvedAlarm key={alarm.id} alarm={alarm} {...data} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

const looks: Record<Alarm['level'], { icon: LucideIcon; color: string }> = {
  critical: { icon: TriangleAlertIcon, color: 'bg-down text-on-down' },
  warning: { icon: BellRingIcon, color: 'bg-waiting text-on-waiting' },
}

function OpenAlarm({ alarm, live, text }: RunData & { alarm: Alarm }) {
  const { t } = useTranslation()
  const format = useFormat()
  const describe = useAlarmText(text)
  const { send, problem } = useAct()
  const { icon: Icon, color } = looks[alarm.level]
  const affected = alarm.affected.map(text.machineName)

  return (
    <li className="grid gap-x-6 gap-y-3 p-4 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span
            className={cn(
              'inline-flex h-6 items-center gap-1.5 rounded-sm px-2 text-xs font-medium',
              color,
            )}
          >
            <Icon className="size-3.5" aria-hidden />
            {t(`alarm.level.${alarm.level}`)}
          </span>
          <h3 className="text-base font-semibold">{describe.title(alarm)}</h3>
        </div>
        <ul className="flex flex-col gap-0.5">
          {alarm.symptoms.map((symptom) => (
            <li key={symptom.kind === 'reading' ? symptom.readingId : symptom.kind}>
              {describe.symptom(alarm.machineId, symptom)}
            </li>
          ))}
        </ul>
        {affected.length > 0 && (
          <p>
            <span className="text-muted-foreground">{t('alarm.affected')}</span>{' '}
            {affected.join(', ')}
          </p>
        )}
        <p className="text-muted-foreground">
          {t('alarm.since', {
            time: format.moment(alarm.openedAt, live.time),
            length: format.length(live.time - alarm.openedAt),
          })}
          {alarm.acknowledgedAt !== null &&
            ` ${t('alarm.seen', { time: format.moment(alarm.acknowledgedAt, live.time) })}`}
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-2 md:flex-col md:items-stretch">
        {alarm.state === 'active' && (
          <Button
            disabled={live.readOnly}
            onClick={() =>
              void send({ type: 'desk', action: { type: 'acknowledge', alarmId: alarm.id } })
            }
          >
            <CheckIcon aria-hidden />
            {t('alarm.acknowledge')}
          </Button>
        )}
        {alarm.machineId && (
          <Button variant="outline" asChild>
            <Link to={`/floor?machine=${alarm.machineId}`}>{t('alarm.openMachine')}</Link>
          </Button>
        )}
        {problem && <p role="alert">{problem}</p>}
      </div>
    </li>
  )
}

function ResolvedAlarm({ alarm, live, text }: RunData & { alarm: Alarm }) {
  const { t } = useTranslation()
  const format = useFormat()
  const describe = useAlarmText(text)
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
      <span className="font-mono">{format.moment(alarm.openedAt, live.time)}</span>
      <span className="font-medium">{describe.title(alarm)}</span>
      <span className="text-muted-foreground">
        {t('alarm.lasted', { length: format.length((alarm.resolvedAt ?? 0) - alarm.openedAt) })}
      </span>
    </li>
  )
}
