import { useTranslation } from 'react-i18next'
import type { FactoryText } from '@/features/run/factory'
import { cn } from '@/lib/utils'
import type { History, Snapshot } from '@/worker/messages'

interface LineSummaryProps {
  live: Snapshot
  steady: Snapshot
  history: History
  text: FactoryText
}

/** The one main number, and one sentence that says what is wrong and why. */
export function LineSummary({ live, steady, history, text }: LineSummaryProps) {
  const { t } = useTranslation()
  const last = steady.machines.length - 1
  const { amount, unit } = text.output(last, steady.machines[last]?.good ?? 0)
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
        <span className="text-muted-foreground text-base">{t('run.goodOutput', { unit })}</span>
      </p>
      <p role="status" className="text-base font-medium">
        <LineStatus live={live} history={history} text={text} />
      </p>
    </div>
  )
}

function LineStatus({ live, history, text }: Omit<LineSummaryProps, 'steady'>) {
  const { t } = useTranslation()
  if (live.resumesAt !== null) return t('run.status.idle')

  const stopped = history.machines.flatMap(({ machineId, segments }) => {
    const current = segments.at(-1)
    return current?.chainId ? [{ machineId, ...current }] : []
  })
  if (stopped.length === 0) {
    const problem = developing(history)
    return problem
      ? t('run.status.developing', {
          machine: text.machineName(problem.machineId),
          fault: text.faultName(problem.machineId, problem.faultId),
        })
      : t('run.status.healthy')
  }

  const causes = new Set(
    stopped.map(({ chainId }) => {
      const causeId = history.chains.find(({ id }) => id === chainId)?.causeId
      const owner = history.machines.find(({ segments }) =>
        segments.some(({ id }) => id === causeId),
      )
      return owner ? text.machineName(owner.machineId) : t('ribbon.wholeLine')
    }),
  )
  return t('run.status.stopped', { count: stopped.length, cause: [...causes].join(', ') })
}

/**
 * A problem the visitor caused that has not stopped its machine yet. Many take a while,
 * and without this the click would seem to do nothing.
 */
function developing({ actions, machines }: History) {
  const last = actions.findLast(({ command }) => command.type === 'causeFault')
  if (last?.command.type !== 'causeFault') return undefined
  const { machineId, faultId } = last.command
  const stoppedSince = machines
    .find((machine) => machine.machineId === machineId)
    ?.segments.some(({ state, start }) => state === 'down' && start >= last.time)
  const repairedSince = actions.some(
    ({ time, command }) =>
      time >= last.time && command.type === 'repair' && command.machineId === machineId,
  )
  return stoppedSince || repairedSince ? undefined : { machineId, faultId }
}
