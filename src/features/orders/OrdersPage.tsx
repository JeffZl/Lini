import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Notice } from '@/components/states/Notice'
import { Button } from '@/components/ui/button'
import { RoleNote } from '@/features/run/RoleMenu'
import { RunPage, type RunData } from '@/features/run/RunPage'
import { useAct } from '@/features/run/useRun'
import { useFormat } from '@/lib/useFormat'
import { cn } from '@/lib/utils'
import type { DeskAction } from '@/model/desk'
import { mayDo } from '@/model/roles'
import type { Ledger } from '@/worker/messages'
import { NewOrder } from './NewOrder'
import { ShiftTarget } from './ShiftTarget'

type Order = Ledger['orders'][number]

export function OrdersPage() {
  const { t } = useTranslation()
  return <RunPage title={t('pages.orders.title')}>{(data) => <Orders {...data} />}</RunPage>
}

const shownClosed = 15

function Orders(data: RunData) {
  const { t } = useTranslation()
  const { ledger, live } = data
  const [adding, setAdding] = useState(false)
  const { send, problem } = useAct()
  const planner = mayDo(live.role, 'plan') && !live.readOnly
  const running = ledger.orders.filter(({ state }) => state === 'running')
  const waiting = ledger.orders.filter(({ state }) => state === 'waiting')
  const closed = ledger.orders.filter(({ closedAt }) => closedAt !== null).slice(0, shownClosed)
  // An order can be complete while its last extra pieces still leave the line.
  const open = [...running, ...waiting].filter(({ closedAt }) => closedAt === null)
  const work = (action: DeskAction) => void send({ type: 'desk', action })

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <ShiftTarget key={ledger.target} {...data} canEdit={planner} />
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t('order.queue')}</h2>
          {planner && !adding && (
            <Button onClick={() => setAdding(true)}>
              <PlusIcon aria-hidden />
              {t('order.add')}
            </Button>
          )}
        </div>
        <RoleNote permission="plan" role={live.role} />
        {planner && adding && <NewOrder {...data} onClose={() => setAdding(false)} />}
        {problem && <p role="alert">{problem}</p>}
        {open.length === 0 ? (
          <Notice title={t('order.none.title')} detail={t('order.none.detail')} />
        ) : (
          <ol className="bg-card divide-y rounded-md border">
            {open.map((order) => {
              const place = waiting.indexOf(order)
              return (
                <OpenOrder key={order.id} order={order} {...data}>
                  {planner && place >= 0 && (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={place === 0}
                        aria-label={t('order.earlier', { id: order.id })}
                        onClick={() => work({ type: 'moveOrder', orderId: order.id, by: -1 })}
                      >
                        <ArrowUpIcon aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={place === waiting.length - 1}
                        aria-label={t('order.later', { id: order.id })}
                        onClick={() => work({ type: 'moveOrder', orderId: order.id, by: 1 })}
                      >
                        <ArrowDownIcon aria-hidden />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('order.cancel', { id: order.id })}
                        onClick={() => work({ type: 'cancelOrder', orderId: order.id })}
                      >
                        <XIcon aria-hidden />
                      </Button>
                    </div>
                  )}
                </OpenOrder>
              )
            })}
          </ol>
        )}
        <p className="text-muted-foreground max-w-prose">{t('order.howPredicted')}</p>
      </section>
      {closed.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('order.closed')}</h2>
          <ul className="divide-y border-y">
            {closed.map((order) => (
              <ClosedOrder key={order.id} order={order} {...data} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function OpenOrder({
  order,
  live,
  text,
  children,
}: RunData & { order: Order; children?: React.ReactNode }) {
  const { t } = useTranslation()
  const format = useFormat()
  const running = order.state === 'running'
  return (
    <li className="grid gap-x-6 gap-y-3 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_9rem]">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold">{text.productName(order.productId)}</h3>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-muted-foreground">{t('order.number', { id: order.id })}</span>
          <span>{t(running ? 'order.state.running' : 'order.state.waiting')}</span>
          {order.urgent && (
            <span className="rounded-sm border border-current px-1.5 text-xs font-medium">
              {t('order.urgent')}
            </span>
          )}
        </p>
        <p>
          {running
            ? t('order.progress', {
                made: format.number(order.delivered),
                amount: text.finished(order.quantity),
              })
            : text.finished(order.quantity)}
        </p>
        {running && (
          <span className="border-muted-foreground bg-background block h-2 max-w-72 rounded-sm border">
            <span
              className="bg-foreground block h-full"
              style={{ width: `${Math.min(1, order.delivered / order.quantity) * 100}%` }}
            />
          </span>
        )}
      </div>
      <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">{t('order.ready')}</dt>
        <dd className={cn('font-mono', live.paused && 'text-muted-foreground')}>
          {order.readyAt !== null && format.moment(order.readyAt, live.time)}
        </dd>
        <dt className="text-muted-foreground">{t('order.due')}</dt>
        <dd className="font-mono">{format.moment(order.dueAt, live.time)}</dd>
        {order.late && (
          <dd className="col-span-2">
            <span className="bg-waiting text-on-waiting inline-flex min-h-6 items-center rounded-sm px-2 text-xs font-medium">
              {t('order.late', { length: format.length((order.readyAt ?? 0) - order.dueAt) })}
            </span>
          </dd>
        )}
      </dl>
      {children}
    </li>
  )
}

function ClosedOrder({ order, live, text }: RunData & { order: Order }) {
  const { t } = useTranslation()
  const format = useFormat()
  const outcome =
    order.state === 'cancelled'
      ? t('order.outcome.cancelled')
      : [
          order.delivered < order.quantity && t('order.outcome.short'),
          order.late ? t('order.outcome.late') : t('order.outcome.onTime'),
        ]
          .filter(Boolean)
          .join(', ')
  return (
    <li className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-3">
      <span className="font-mono">{format.moment(order.closedAt ?? 0, live.time)}</span>
      <span className="font-medium">{text.productName(order.productId)}</span>
      <span>
        {t('order.progress', {
          made: format.number(order.delivered),
          amount: text.finished(order.quantity),
        })}
      </span>
      <span className="text-muted-foreground">{outcome}</span>
    </li>
  )
}
