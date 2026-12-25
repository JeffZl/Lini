import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { useFormat } from '@/lib/useFormat'

interface NumberFieldProps {
  label: string
  value: number
  limits: { min: number; max: number }
  whole?: boolean
  onChange: (value: number) => void
}

/** Keeps what is being typed, and only passes on numbers that are allowed. */
export function NumberField({ label, value, limits, whole = false, onChange }: NumberFieldProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const helpId = useId()
  const [typed, setTyped] = useState<string>()
  const { min, max } = limits

  const allowed = (text: string) => {
    const number = Number(text)
    const fits = text.trim() !== '' && Number.isFinite(number) && number >= min && number <= max
    return fits && (!whole || Number.isInteger(number)) ? number : undefined
  }
  const wrong = typed !== undefined && allowed(typed) === undefined

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label className="flex min-w-0 flex-1 flex-col justify-end gap-1">
        <span>{label}</span>
        <Input
          type="number"
          inputMode={whole ? 'numeric' : 'decimal'}
          step={whole ? 1 : 'any'}
          min={min}
          max={max}
          value={typed ?? value}
          aria-invalid={wrong}
          aria-describedby={wrong ? helpId : undefined}
          onChange={({ target }) => {
            setTyped(target.value)
            const number = allowed(target.value)
            if (number !== undefined && number !== value) onChange(number)
          }}
          // A wrong number stays, with the reason below it.
          onBlur={() => {
            if (!wrong) setTyped(undefined)
          }}
        />
      </label>
      {wrong && (
        <p id={helpId} role="alert">
          {t('builder.form.range', {
            min: format.number(min, min % 1 ? 3 : 0),
            max: format.number(max),
          })}
        </p>
      )}
    </div>
  )
}
