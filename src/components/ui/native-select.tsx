import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** The browser's own list, which works best by touch and with screen readers. */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'border-muted-foreground bg-card h-11 w-full min-w-0 rounded-md border px-3 text-sm disabled:opacity-50 lg:pointer-fine:h-9',
        className,
      )}
      {...props}
    />
  )
}
