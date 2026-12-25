import { useTranslation } from 'react-i18next'
import { FloorMap } from '@/components/floor/FloorMap'
import { RibbonPreview } from '@/components/ribbon/RibbonPreview'
import { between, recentWindow, upTo } from '@/components/ribbon/ribbon'
import { PageHeading } from '@/components/states/PageHeading'
import { useAlarmText } from '@/features/alarms/alarmText'
import { ChallengePanel } from '@/features/challenges/ChallengePanel'
import { LineStatus } from '@/features/floor/LineSummary'
import { RunNotices } from '@/features/run/RunNotices'
import type { RunData } from '@/features/run/RunPage'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import { cn } from '@/lib/utils'
import { useFit } from './useFit'

const shownAlarms = 2

export function TvView({ template, live, steady, history, ledger, text }: RunData) {
  const { t } = useTranslation()
  const format = useFormat()
  const message = useMessage()
  const describe = useAlarmText(text)
  const { ref, fit } = useFit(template.machines.length)

  const still = live.paused || live.readOnly
  const last = steady.machines.length - 1
  const { amount } = text.output(last, steady.machines[last]?.good ?? 0)
  const alarms = ledger.alarms
    .filter(({ state }) => state !== 'resolved')
    .sort((a, b) => Number(b.level === 'critical') - Number(a.level === 'critical'))
  const window = recentWindow(live.shift, live.time)
  const order = ledger.orders.find(({ state }) => state === 'running')

  return (
    <div className={cn(fit && 'relative h-svh overflow-hidden')}>
      <div
        ref={ref}
        data-testid="tv"
        className={cn('flex flex-col gap-4 p-5', fit && 'absolute origin-top-left')}
        style={
          fit
            ? {
                width: fit.width,
                left: fit.left,
                top: fit.top,
                transform: `scale(${fit.scale})`,
              }
            : undefined
        }
      >
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div>
            <PageHeading title={text.name} />
            <p className="text-muted-foreground text-base">
              {t('app.simulation')}
              {order && `, ${text.productName(order.productId)}`}
            </p>
          </div>
          <p className={cn('flex items-baseline gap-2', still && 'text-muted-foreground')}>
            <span className="font-mono text-2xl font-medium" data-testid="output">
              {amount}
            </span>
            <span className="text-muted-foreground text-lg">
              {t('run.goodOutput', { target: text.finished(ledger.target) })}
            </span>
          </p>
          <p className={cn('text-lg', still && 'text-muted-foreground')}>
            {t('oee.name')}{' '}
            <span className="font-mono text-xl font-medium">{format.share(ledger.oee.value)}</span>
          </p>
          <div className="text-right">
            <p className="flex items-center justify-end gap-3">
              {live.paused && (
                <span className="bg-foreground text-background rounded-sm px-2 text-lg font-semibold">
                  {t('run.paused')}
                </span>
              )}
              <span
                className={cn('font-mono text-xl font-medium', still && 'text-muted-foreground')}
                data-testid="clock"
              >
                {format.time(steady.time)}
              </span>
            </p>
            <p className="text-muted-foreground">
              {t('run.day', { day: format.day(steady.time), shift: message(live.shift.name) })},{' '}
              {t('run.speed', { value: live.speed })}
            </p>
          </div>
        </div>

        <RunNotices live={live} />
        <ChallengePanel status={ledger.challenge} live={live} short />

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-lg">
          <p role="status" className="font-semibold">
            <LineStatus template={template} live={live} history={history} text={text} />
          </p>
          {alarms.slice(0, shownAlarms).map((alarm) => (
            <p
              key={alarm.id}
              className={cn(
                'rounded-md px-3 py-1 font-medium',
                alarm.level === 'critical' ? 'bg-down text-on-down' : 'bg-waiting text-on-waiting',
              )}
            >
              {describe.title(alarm)}
            </p>
          ))}
          <p className="text-muted-foreground">
            {alarms.length === 0
              ? t('tv.noAlarms')
              : alarms.length > shownAlarms &&
                t('tv.moreAlarms', { value: alarms.length - shownAlarms })}
          </p>
        </div>

        <section aria-label={t('floorMap.label')} className="bg-card rounded-md border p-4">
          <FloorMap
            machines={text.floorMachines(live, steady)}
            buffers={text.floorBuffers(live)}
            paused={still}
          />
        </section>
        <section className="bg-card rounded-md border p-4">
          <RibbonPreview
            {...window}
            label={t('tv.ribbon')}
            machines={between(upTo(text.ribbon(history), live.time), window.start)}
          />
        </section>
      </div>
    </div>
  )
}
