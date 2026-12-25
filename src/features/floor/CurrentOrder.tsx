import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import type { Ledger } from '@/worker/messages'

/** What the line is making now, and whether it will be ready in time. */
export function CurrentOrder({ ledger, text }: { ledger: Ledger; text: FactoryText }) {
  const { t } = useTranslation()
  const format = useFormat()
  const order = ledger.orders.find(({ closedAt }) => closedAt === null)
  return (
    <Link
      to="/orders"
      className="inline-flex min-h-11 flex-wrap items-center gap-x-2 underline-offset-4 hover:underline"
    >
      {order?.state === 'running' ? (
        <>
          <span className="font-medium">{text.productName(order.productId)}</span>
          <span className="text-muted-foreground">
            {t('order.progress', {
              made: format.number(order.delivered),
              amount: text.finished(order.quantity),
            })}
          </span>
          {order.late && (
            <span className="bg-waiting text-on-waiting rounded-sm px-2 py-0.5 text-xs font-medium">
              {t('order.lateShort')}
            </span>
          )}
        </>
      ) : (
        t('order.none.title')
      )}
    </Link>
  )
}
