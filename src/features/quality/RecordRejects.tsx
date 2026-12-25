import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import type { RunData } from '@/features/run/RunPage'
import { useAct } from '@/features/run/useRun'
import { useMessage } from '@/lib/useMessage'
import { outputOf } from '@/templates'

/** An operator found bad products that the machine did not notice. */
export function RecordRejects({
  template,
  steady,
  text,
  onClose,
}: RunData & { onClose: () => void }) {
  const { t } = useTranslation()
  const message = useMessage()
  const { send, problem } = useAct()
  const [address] = useSearchParams()
  // Finished products have left the line, so the last machine is not among them.
  const machines = template.machines.slice(0, template.buffers.length)
  const [machineId, setMachineId] = useState(
    () => machines.find(({ id }) => id === address.get('machine'))?.id ?? machines[0]?.id ?? '',
  )
  const row = machines.findIndex(({ id }) => id === machineId)
  const defects = machines[row]?.defects ?? []
  const [chosen, setChosen] = useState('')
  const defectId = defects.some(({ id }) => id === chosen) ? chosen : (defects[0]?.id ?? '')
  const [amount, setAmount] = useState('1')
  const material = outputOf(template, row)

  const save = async () => {
    const pieces = Math.round(Number(amount) * (material?.pieces ?? 1))
    const done = await send({
      type: 'command',
      command: { type: 'reject', machineId, defectId, pieces },
    })
    if (done) onClose()
  }

  return (
    <form
      aria-label={t('quality.record.open')}
      className="bg-card grid gap-4 rounded-md border p-4 md:grid-cols-3"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <Field label={t('quality.record.machine')}>
        <NativeSelect value={machineId} onChange={(event) => setMachineId(event.target.value)}>
          {machines.map(({ id }) => (
            <option key={id} value={id}>
              {text.machineName(id)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('quality.record.defect')}>
        <NativeSelect value={defectId} onChange={(event) => setChosen(event.target.value)}>
          {defects.map(({ id, name }) => (
            <option key={id} value={id}>
              {message(name)}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field label={t('quality.record.amount', { unit: message(material?.unit ?? '') })}>
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          required
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </Field>
      <p className="text-muted-foreground md:col-span-3">
        {t('quality.record.available', {
          amount: text.pieces(machineId, steady.buffers[row] ?? 0),
        })}{' '}
        {t('quality.record.about')}
      </p>
      {problem && (
        <p role="alert" className="md:col-span-3">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2 md:col-span-3">
        <Button type="submit">{t('quality.record.submit')}</Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  )
}
