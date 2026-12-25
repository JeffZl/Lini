import type { ReactNode } from 'react'

/** A form field with its name above it. */
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="flex min-w-0 flex-col gap-1">
    <span>{label}</span>
    {children}
  </label>
)
