import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { MachineState } from '@/model/state'
import { stateLook } from './stateLook'

export function StateBadge({ state }: { state: MachineState }) {
  const { t } = useTranslation()
  const { icon: Icon, badge } = stateLook[state]
  return (
    <span
      className={cn(
        'inline-flex h-6 w-fit items-center gap-1.5 rounded-sm border px-2 text-xs font-medium whitespace-nowrap',
        badge,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {t(`state.name.${state}`)}
    </span>
  )
}
