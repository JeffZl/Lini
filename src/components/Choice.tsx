import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface ChoiceProps<Value extends string | number> {
  /** For screen readers. */
  label: string
  value: Value | undefined
  options: readonly { value: Value; label: string }[]
  onChange: (value: Value) => void
  disabled?: boolean
  className?: string
}

/** A few options side by side, one of them chosen. */
export function Choice<Value extends string | number>(props: ChoiceProps<Value>) {
  const { label, value, options, onChange, disabled, className } = props
  return (
    <div role="group" aria-label={label} className="flex">
      {options.map((option, index) => (
        <Button
          key={option.value}
          variant="outline"
          aria-pressed={option.value === value}
          disabled={disabled}
          className={cn(
            'min-w-11 rounded-none px-3',
            index > 0 && 'border-l-0',
            index === 0 && 'rounded-l-md',
            index === options.length - 1 && 'rounded-r-md',
            option.value === value &&
              'bg-foreground text-background hover:bg-foreground/90 hover:text-background',
            className,
          )}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}
