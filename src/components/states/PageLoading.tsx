import { useTranslation } from 'react-i18next'
import { Skeleton } from '@/components/ui/skeleton'

export function PageLoading() {
  const { t } = useTranslation()
  return (
    <div role="status" className="flex flex-col gap-4 p-4">
      <span className="sr-only">{t('common.loading')}</span>
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-32 w-full max-w-xl" />
    </div>
  )
}
