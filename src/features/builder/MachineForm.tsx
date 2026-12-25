import { PlusIcon, Trash2Icon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Field } from '@/components/Field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import {
  findType,
  limits,
  units,
  type Blueprint,
  type BlueprintMachine,
  type Portion,
} from '@/templates/custom'
import { addPart, changeMachine, connect, disconnect, removeMachine, removePart } from './edit'
import { NumberField } from './NumberField'
import type { Change, DrawingText } from './useDrawing'

interface MachineFormProps {
  machine: BlueprintMachine
  blueprint: Blueprint
  text: DrawingText
  change: Change
  onClose: () => void
}

/** Everything that can be set for one machine. */
export function MachineForm({ machine, blueprint, text, change, onClose }: MachineFormProps) {
  const { t } = useTranslation()
  const { id, takes, makes, to } = machine
  const kind = findType(machine.type)?.kind
  const isAssembly = kind === 'assembly'
  const set = (changes: Partial<BlueprintMachine>) =>
    change((now) => changeMachine(now, id, changes), `${id} ${Object.keys(changes).join()}`)
  const problems = text.problems.filter(({ machineId }) => machineId === id)

  const goals = blueprint.machines
    .filter((other) => other.id !== id)
    .flatMap((other) =>
      other.takes.map((_, input) => ({
        value: `${other.id}:${input}`,
        label:
          other.takes.length > 1
            ? t('builder.form.toPart', { machine: text.nameOf(other), number: input + 1 })
            : text.nameOf(other),
      })),
    )

  return (
    <div className="flex flex-col gap-4">
      {problems.length > 0 && (
        <ul className="bg-waiting text-on-waiting flex flex-col gap-1 rounded-md p-3">
          {problems.map(({ key, words }) => (
            <li key={key}>{words}</li>
          ))}
        </ul>
      )}
      <Field label={t('builder.form.machineName')}>
        <Input
          value={machine.name ?? ''}
          maxLength={limits.nameLength}
          placeholder={text.typeName(machine)}
          onChange={({ target }) => set({ name: target.value === '' ? null : target.value })}
        />
      </Field>
      <Field label={t('builder.form.to')}>
        <NativeSelect
          value={to ? `${to.machine}:${to.input}` : ''}
          onChange={({ target }) => {
            const [goal, input] = target.value.split(':')
            change((now) => (goal ? connect(now, id, goal, Number(input)) : disconnect(now, id)))
          }}
        >
          <option value="">{t('builder.form.nowhere')}</option>
          {goals.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </Field>

      <fieldset className="flex flex-col gap-2 border-t pt-3">
        <legend className="float-left font-semibold">{t('builder.form.takes')}</legend>
        {takes.map((portion, part) => (
          <div key={part} className="flex flex-col gap-1">
            {isAssembly && (
              <p className="text-muted-foreground">
                {t('builder.form.takesPart', { number: part + 1 })}
              </p>
            )}
            <div className="flex items-end gap-2">
              <PortionFields
                key={`${id}-${takes.length}-${part}`}
                portion={portion}
                text={text}
                onChange={(changed) =>
                  set({ takes: takes.map((old, input) => (input === part ? changed : old)) })
                }
              />
              {takes.length > 2 && (
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t('builder.form.removePart', { number: part + 1 })}
                  onClick={() => change((now) => removePart(now, id, part))}
                >
                  <Trash2Icon aria-hidden />
                </Button>
              )}
            </div>
          </div>
        ))}
        {isAssembly && takes.length < limits.inputs && (
          <Button
            variant="outline"
            className="self-start"
            onClick={() => change((now) => addPart(now, id))}
          >
            <PlusIcon aria-hidden />
            {t('builder.form.addPart')}
          </Button>
        )}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="float-left font-semibold">{t('builder.form.makes')}</legend>
        <PortionFields
          portion={makes}
          text={text}
          onChange={(changed) => set({ makes: changed })}
        />
        <p className="text-muted-foreground">
          {t(kind === 'batch' ? 'builder.form.batchHelp' : 'builder.form.ratioHelp')}
        </p>
      </fieldset>

      <div className="grid grid-cols-2 gap-3 border-t pt-3">
        <NumberField
          label={t('builder.form.speed', { unit: text.unit(`${makes.unit}sPerHour`) })}
          value={machine.perHour}
          limits={limits.perHour}
          onChange={(perHour) => set({ perHour })}
        />
        <NumberField
          label={t('builder.form.stations')}
          value={machine.stations}
          limits={limits.stations}
          whole
          onChange={(stations) => set({ stations })}
        />
        <NumberField
          label={t('builder.form.rejects')}
          value={machine.rejects}
          limits={limits.rejects}
          onChange={(rejects) => set({ rejects })}
        />
        <NumberField
          label={t('builder.form.failures')}
          value={machine.failures}
          limits={limits.failures}
          onChange={(failures) => set({ failures })}
        />
        <NumberField
          label={t('builder.form.setup')}
          value={machine.setupMinutes}
          limits={limits.setupMinutes}
          onChange={(setupMinutes) => set({ setupMinutes })}
        />
        {to && (
          <NumberField
            label={t('builder.form.buffer', { unit: text.unit(makes.unit) })}
            value={machine.buffer}
            limits={limits.buffer}
            onChange={(buffer) => set({ buffer })}
          />
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Button variant="outline" onClick={onClose}>
          {t('builder.form.done')}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            change((now) => removeMachine(now, id))
            onClose()
          }}
        >
          <Trash2Icon aria-hidden />
          {t('builder.form.remove')}
        </Button>
      </div>
    </div>
  )
}

interface PortionFieldsProps {
  portion: Portion
  text: DrawingText
  onChange: (portion: Portion) => void
}

function PortionFields({ portion, text, onChange }: PortionFieldsProps) {
  const { t } = useTranslation()
  return (
    <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
      <NumberField
        label={t('builder.form.amount')}
        value={portion.amount}
        limits={limits.amount}
        onChange={(amount) => onChange({ ...portion, amount })}
      />
      <Field label={t('builder.form.unit')}>
        <NativeSelect
          value={portion.unit}
          onChange={({ target }) => onChange({ ...portion, unit: target.value as Portion['unit'] })}
        >
          {units.map((unit) => (
            <option key={unit} value={unit}>
              {text.unit(unit)}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </div>
  )
}
