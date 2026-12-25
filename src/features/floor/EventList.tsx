import { useTranslation } from 'react-i18next'
import { stateLook } from '@/components/floor/stateLook'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import type { Action } from '@/model/run'
import type { MachineState } from '@/model/state'
import type { History, Ledger } from '@/worker/messages'

interface Entry {
  key: string
  time: number
  words: string
  state?: MachineState
  by?: Action['by']
}

const shown = 12

interface EventListProps {
  history: History
  ledger: Ledger
  text: FactoryText
}

/** What happened, newest first. Things the visitor caused are marked as such. */
export function EventList({ history, ledger, text }: EventListProps) {
  const { t } = useTranslation()
  const format = useFormat()

  const owner = (item: { machineId: string | null } | undefined) =>
    item?.machineId ? text.machineName(item.machineId) : t('downtime.wholeLine')

  const describe = ({ command }: Action): string => {
    switch (command.type) {
      case 'causeFault':
        return t('event.causeFault', {
          machine: text.machineName(command.machineId),
          fault: text.faultName(command.machineId, command.faultId),
        })
      case 'cutPower':
      case 'delayMaterial':
        return t(`event.${command.type}`, { length: format.minutes(command.seconds) })
      case 'stop':
      case 'start':
      case 'repair':
      case 'maintain':
      case 'staff':
        return t(`event.${command.type}`, { machine: text.machineName(command.machineId) })
      case 'reject':
        return t('event.reject', {
          machine: text.machineName(command.machineId),
          amount: text.pieces(command.machineId, command.pieces),
          defect: text.defectName(command.machineId, command.defectId),
        })
      case 'acknowledge':
        return t('event.acknowledge', {
          machine: owner(ledger.alarms.find(({ id }) => id === command.alarmId)),
        })
      case 'explain':
        return t('event.explain', {
          machine: owner(ledger.downtime.find(({ chainId }) => chainId === command.chainId)),
          reason: text.reasonName(command.reasonId),
        })
      case 'addOrder':
        return t('event.addOrder', {
          product: text.productName(command.productId),
          amount: text.finished(command.quantity),
        })
      case 'moveOrder':
      case 'cancelOrder':
        return t(`event.${command.type}`, { id: command.orderId })
      case 'setTarget':
        return t('event.setTarget', { amount: text.finished(command.units) })
    }
  }

  const entries: Entry[] = [
    ...history.actions.map((action, index) => ({
      key: `action-${action.time}-${index}`,
      time: action.time,
      words: describe(action),
      by: action.by,
    })),
    ...history.machines.flatMap(({ machineId, segments }) =>
      segments
        .filter(({ chainId }) => chainId)
        .map(({ id, start, state, changeover, service, product }) => ({
          key: id,
          time: start,
          words: t('event.state', {
            machine: text.machineName(machineId),
            state: changeover
              ? t('ribbon.change', { product: text.productName(product) })
              : service
                ? t('ribbon.service')
                : t(`state.name.${state}`),
          }),
          state,
        })),
    ),
  ]
    .sort((a, b) => b.time - a.time)
    .slice(0, shown)

  return (
    <section className="bg-card rounded-md border p-3 lg:p-4">
      <h2 className="mb-2 text-base font-semibold">{t('event.title')}</h2>
      {entries.length === 0 ? (
        <p className="text-muted-foreground">{t('event.none')}</p>
      ) : (
        <ol className="divide-y">
          {entries.map(({ key, time, words, state, by }) => {
            const Icon = state && stateLook[state].icon
            return (
              <li key={key} className="flex min-h-9 items-center gap-3 py-1">
                <span className="font-mono">{format.time(time)}</span>
                {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
                <span>{words}</span>
                {by && (
                  <span className="text-muted-foreground ml-auto rounded-sm border px-1.5 text-xs">
                    {by === 'simulation' ? t('event.simulation') : t(`role.name.${by}`)}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
