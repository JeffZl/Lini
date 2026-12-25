import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { StateBadge } from '@/components/floor/StateBadge'
import { Notice } from '@/components/states/Notice'
import { NativeSelect } from '@/components/ui/native-select'
import { RoleNote } from '@/features/run/RoleMenu'
import { RunPage, type RunData } from '@/features/run/RunPage'
import { useAct } from '@/features/run/useRun'
import { useFormat } from '@/lib/useFormat'
import type { Downtime } from '@/model/desk'
import { mayDo } from '@/model/roles'
import { ReasonChart } from './ReasonChart'

export function DowntimePage() {
  const { t } = useTranslation()
  return <RunPage title={t('pages.downtime.title')}>{(data) => <DowntimeView {...data} />}</RunPage>
}

const shown = 40

function DowntimeView(data: RunData) {
  const { t } = useTranslation()
  const { ledger, live, text } = data
  if (ledger.downtime.length === 0) {
    return <Notice title={t('downtime.none.title')} detail={t('downtime.none.detail')} />
  }
  const missing = ledger.downtime.filter(({ reasonId }) => reasonId === null)
  const explained = ledger.downtime.filter(({ reasonId }) => reasonId !== null).slice(0, shown)

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <ReasonChart reasons={ledger.reasons} text={text} />
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          {t('downtime.missing', { value: missing.length })}
        </h2>
        {missing.length === 0 ? (
          <p className="text-muted-foreground">{t('downtime.allExplained')}</p>
        ) : (
          <>
            <RoleNote permission="explain" role={live.role} />
            <StopList stops={missing} {...data} />
          </>
        )}
      </section>
      {explained.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('downtime.explained')}</h2>
          <StopList stops={explained} {...data} />
        </section>
      )}
      <p className="text-muted-foreground max-w-prose">{t('downtime.howCost')}</p>
    </div>
  )
}

const StopList = ({ stops, ...data }: RunData & { stops: Downtime[] }) => (
  <ul className="bg-card divide-y rounded-md border">
    {stops.map((stop) => (
      <Stop key={stop.chainId} stop={stop} {...data} />
    ))}
  </ul>
)

function Stop({ stop, live, text }: RunData & { stop: Downtime }) {
  const { t } = useTranslation()
  const format = useFormat()
  const name = stop.machineId ? text.machineName(stop.machineId) : t('downtime.wholeLine')
  // When the whole line stopped, the title already says so.
  const affected = stop.machineId
    ? stop.affected.map(({ machineId }) => text.machineName(machineId))
    : []
  return (
    <li className="grid gap-x-6 gap-y-3 p-4 md:grid-cols-[minmax(0,1fr)_14rem] lg:grid-cols-[minmax(0,1fr)_14rem_9rem]">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-base font-semibold">{name}</h3>
          <StateBadge state={stop.state} />
        </div>
        <p>
          <span className="font-mono">{format.moment(stop.start, live.time)}</span>{' '}
          {t(stop.end === null ? 'downtime.lengthSoFar' : 'downtime.length', {
            length: format.length(stop.seconds),
          })}
        </p>
        {affected.length > 0 && (
          <p className="text-muted-foreground">
            {t('alarm.affected')} {affected.join(', ')}
          </p>
        )}
      </div>
      <Reason stop={stop} name={name} live={live} text={text} />
      <div className="md:max-lg:col-span-2 lg:text-right">
        <p className="font-mono text-base">{format.rupiah(stop.cost)}</p>
        <p className="text-muted-foreground text-xs">
          {stop.lostUnits > 0
            ? t('downtime.estimate', { amount: text.finished(stop.lostUnits) })
            : t('downtime.absorbed')}
        </p>
      </div>
    </li>
  )
}

function Reason({
  stop,
  name,
  live,
  text,
}: Pick<RunData, 'live' | 'text'> & { stop: Downtime; name: string }) {
  const { t } = useTranslation()
  const { send, problem } = useAct()
  const [saving, setSaving] = useState(false)
  if (stop.planned || !mayDo(live.role, 'explain')) {
    return (
      <p className={stop.reasonId ? 'font-medium' : 'text-muted-foreground'}>
        {stop.reasonId ? text.reasonName(stop.reasonId) : t('downtime.noReason')}
      </p>
    )
  }
  const choose = async (reasonId: string) => {
    setSaving(true)
    await send({ type: 'desk', action: { type: 'explain', chainId: stop.chainId, reasonId } })
    setSaving(false)
  }
  return (
    <div>
      <NativeSelect
        aria-label={t('downtime.reasonFor', { machine: name })}
        value={stop.reasonId ?? ''}
        disabled={saving || live.readOnly}
        onChange={(event) => void choose(event.target.value)}
      >
        <option value="" disabled>
          {t('downtime.choose')}
        </option>
        {text.reasonsFor(stop.machineId).map((reasonId) => (
          <option key={reasonId} value={reasonId}>
            {text.reasonName(reasonId)}
          </option>
        ))}
      </NativeSelect>
      {problem && <p role="alert">{problem}</p>}
    </div>
  )
}
