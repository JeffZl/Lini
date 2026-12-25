import { BellIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { OeeValue } from '@/features/oee/OeeValue'
import type { FactoryText } from '@/features/run/factory'
import { cn } from '@/lib/utils'
import type { Template } from '@/templates'
import type { History, Ledger, Snapshot } from '@/worker/messages'

interface LineSummaryProps {
  template: Template
  live: Snapshot
  steady: Snapshot
  history: History
  ledger: Ledger
  text: FactoryText
}

/** The one main number, and one sentence that says what is wrong and why. */
export function LineSummary({ template, live, steady, history, ledger, text }: LineSummaryProps) {
  const { t } = useTranslation()
  const last = steady.machines.length - 1
  const { amount } = text.output(last, steady.machines[last]?.good ?? 0)
  const alarms = ledger.alarms.filter(({ state }) => state !== 'resolved').length
  return (
    <div className="flex flex-col gap-1 lg:items-end">
      <p
        className={cn(
          'flex items-baseline gap-2',
          (live.paused || live.readOnly) && 'text-muted-foreground',
        )}
      >
        <span className="font-mono text-2xl font-medium" data-testid="output">
          {amount}
        </span>
        <span className="text-muted-foreground text-base">
          {t('run.goodOutput', { target: text.finished(ledger.target) })}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-x-4 lg:justify-end">
        <p className="flex items-center gap-2 text-base">
          {t('oee.name')}
          <OeeValue
            oee={ledger.oee}
            scope={t('report.thisShift')}
            template={template}
            text={text}
            className={cn('font-medium', live.paused && 'text-muted-foreground')}
          />
        </p>
        <p role="status" className="text-base font-medium">
          <LineStatus template={template} live={live} history={history} text={text} />
        </p>
        {alarms > 0 && (
          <Link
            to="/alarms"
            className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4"
          >
            <BellIcon className="size-4" aria-hidden />
            {t('alarm.open', { value: alarms })}
          </Link>
        )}
      </div>
    </div>
  )
}

/** One sentence that says what is wrong and why. */
export function LineStatus({
  template,
  live,
  history,
  text,
}: Omit<LineSummaryProps, 'steady' | 'ledger'>) {
  const { t } = useTranslation()
  if (live.resumesAt !== null) return t('run.status.idle')

  const stopped = history.machines.flatMap(({ machineId, segments }) => {
    const current = segments.at(-1)
    return current?.chainId ? [{ machineId, ...current }] : []
  })
  const segments = history.machines.flatMap((machine) => machine.segments)
  const planned = (chainId: string | null) => {
    const causeId = history.chains.find(({ id }) => id === chainId)?.causeId
    const cause = segments.find(({ id }) => id === causeId)
    return cause?.changeover || cause?.service ? cause : undefined
  }
  const problems = stopped.filter(({ chainId }) => !planned(chainId))
  const slowed = template.machines.findIndex((_, row) => (live.machines[row]?.stationsOut ?? 0) > 0)
  if (problems.length === 0) {
    const work = planned(stopped[0]?.chainId ?? null)
    if (work?.service) {
      return t('run.status.service', { machine: text.machineName(owner(history, work.id)) })
    }
    if (work) return t('ribbon.change', { product: text.productName(work.product) })
    if (slowed >= 0) {
      return t('run.status.stations', {
        machine: text.machineName(template.machines[slowed]?.id ?? ''),
        out: live.machines[slowed]?.stationsOut ?? 0,
        all: template.machines[slowed]?.stations ?? 1,
      })
    }
    const problem = developing(history, template)
    return problem
      ? t('run.status.developing', {
          machine: text.machineName(problem.machineId),
          fault: text.faultName(problem.machineId, problem.faultId),
        })
      : t('run.status.healthy')
  }

  const causes = new Set(
    problems.map(({ chainId }) => {
      const causeId = history.chains.find(({ id }) => id === chainId)?.causeId
      return causeId ? text.machineName(owner(history, causeId)) : t('ribbon.wholeLine')
    }),
  )
  return t('run.status.stopped', { count: problems.length, cause: [...causes].join(', ') })
}

/** The machine that a stop belongs to. */
const owner = ({ machines }: History, segmentId: string) =>
  machines.find(({ segments }) => segments.some(({ id }) => id === segmentId))?.machineId ?? ''

/**
 * A problem the visitor caused that has not stopped its machine yet. Many take a while,
 * and without this the click would seem to do nothing.
 */
function developing({ actions, machines }: History, template: Template) {
  const last = actions.findLast(({ command }) => command.type === 'causeFault')
  if (last?.command.type !== 'causeFault') return undefined
  const { machineId, faultId } = last.command
  // A station that stood still is not a developing problem: it is over once it works again.
  const fault = template.machines
    .find(({ id }) => id === machineId)
    ?.faults.find(({ id }) => id === faultId)
  if (fault?.kind === 'sudden' && fault.stops === 'station') return undefined
  const stoppedSince = machines
    .find((machine) => machine.machineId === machineId)
    ?.segments.some(({ state, start }) => state === 'down' && start >= last.time)
  const repairedSince = actions.some(
    ({ time, command }) =>
      time >= last.time &&
      (command.type === 'repair' || command.type === 'maintain') &&
      command.machineId === machineId,
  )
  return stoppedSince || repairedSince ? undefined : { machineId, faultId }
}
