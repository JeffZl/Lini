import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import type { RunData } from '@/features/run/RunPage'
import { useAct } from '@/features/run/useRun'

const day = 24 * 3600

/** Simulated time counts as if it were UTC, so no time zone may get in between. */
const toField = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 16)
const fromField = (value: string) => Date.parse(`${value}:00Z`) / 1000

export function NewOrder({ template, live, text, onClose }: RunData & { onClose: () => void }) {
  const { t } = useTranslation()
  const { send, problem } = useAct()
  const [productId, setProductId] = useState(template.products[0]?.id ?? '')
  const [quantity, setQuantity] = useState(String(template.orderSizes[0] ?? 1))
  const [due, setDue] = useState(() => toField(live.shift.end + day))
  const [urgent, setUrgent] = useState(false)

  const add = async () => {
    const done = await send({
      type: 'desk',
      action: {
        type: 'addOrder',
        productId,
        quantity: Number(quantity),
        dueAt: fromField(due),
        urgent,
      },
    })
    if (done) onClose()
  }

  return (
    <form
      aria-label={t('order.add')}
      className="bg-card grid gap-4 rounded-md border p-4 md:grid-cols-3"
      onSubmit={(event) => {
        event.preventDefault()
        void add()
      }}
    >
      <Field label={t('order.form.product')}>
        <NativeSelect value={productId} onChange={(event) => setProductId(event.target.value)}>
          {template.products.map(({ id }) => (
            <option key={id} value={id}>
              {text.productName(id)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('order.form.quantity', { unit: text.finishedUnit })}>
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          required
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </Field>
      <Field label={t('order.form.due')}>
        <Input
          type="datetime-local"
          required
          min={toField(live.time)}
          value={due}
          onChange={(event) => setDue(event.target.value)}
        />
      </Field>
      <label className="flex min-h-11 items-center gap-3 md:col-span-3">
        <input
          type="checkbox"
          className="accent-foreground size-5"
          checked={urgent}
          onChange={(event) => setUrgent(event.target.checked)}
        />
        {t('order.form.urgent')}
      </label>
      {problem && (
        <p role="alert" className="md:col-span-3">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2 md:col-span-3">
        <Button type="submit">{t('order.form.submit')}</Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  )
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="flex min-w-0 flex-col gap-1">
    <span>{label}</span>
    {children}
  </label>
)
