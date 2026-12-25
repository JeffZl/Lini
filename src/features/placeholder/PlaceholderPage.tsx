import { useTranslation } from 'react-i18next'
import type { PageId } from '@/components/shell/pages'
import { Notice } from '@/components/states/Notice'
import { PageHeading } from '@/components/states/PageHeading'

export type UnbuiltPage = Exclude<PageId, 'floor' | 'alarms' | 'downtime' | 'orders' | 'reports'>

/** Stands in for each page until its own phase builds it. */
export function PlaceholderPage({ page }: { page: UnbuiltPage }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-4">
      <PageHeading title={t(`pages.${page}.title`)} />
      <Notice title={t('pages.notReady')} detail={t(`pages.${page}.plan`)} />
    </div>
  )
}
