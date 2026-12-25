import { TriangleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface NoticeProps {
  title: string
  detail: string
  /** An error is announced to screen readers and gets a warning icon. */
  kind?: 'empty' | 'error'
  action?: ReactNode
}

/** What a page or panel shows when it has nothing to show, or could not load. */
export function Notice({ title, detail, kind = 'empty', action }: NoticeProps) {
  return (
    <div
      role={kind === 'error' ? 'alert' : undefined}
      className="bg-card flex max-w-xl items-start gap-3 rounded-md border p-4"
    >
      {kind === 'error' && (
        <TriangleAlertIcon className="text-destructive mt-0.5 size-5 shrink-0" aria-hidden />
      )}
      <div className="flex flex-col items-start gap-1">
        <p className="text-base font-semibold">{title}</p>
        <p className="text-muted-foreground">{detail}</p>
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  )
}
