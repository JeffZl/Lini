import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { RunData } from '@/features/run/RunPage'
import { useAct } from '@/features/run/useRun'

/** Good output of this shift against its target, which a manager may change. */
export function ShiftTarget({ steady, ledger, text, canEdit }: RunData & { canEdit: boolean }) {
  const { t } = useTranslation()
  const { send, problem } = useAct()
  const [draft, setDraft] = useState<string>()
  const last = steady.machines.length - 1
  const { amount } = text.output(last, steady.machines[last]?.good ?? 0)

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{t('order.target.title')}</h2>
      <p className="text-base">
        {t('order.target.progress', { made: amount, amount: text.finished(ledger.target) })}
      </p>
      {canEdit && draft === undefined && (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => setDraft(String(ledger.target))}
        >
          {t('order.target.change')}
        </Button>
      )}
      {canEdit && draft !== undefined && (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void send({ type: 'desk', action: { type: 'setTarget', units: Number(draft) } }).then(
              (done) => {
                if (done) setDraft(undefined)
              },
            )
          }}
        >
          <label className="flex w-40 flex-col gap-1">
            <span>{t('order.target.label', { unit: text.finishedUnit })}</span>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              required
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          </label>
          <Button type="submit">{t('order.target.save')}</Button>
          <Button type="button" variant="ghost" onClick={() => setDraft(undefined)}>
            {t('common.cancel')}
          </Button>
        </form>
      )}
      {problem && <p role="alert">{problem}</p>}
    </section>
  )
}
