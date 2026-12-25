import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { PageHeading } from '@/components/states/PageHeading'
import { Button } from '@/components/ui/button'

/** Phase 3 replaces this with the choice of factories. */
export function StartPage() {
  const { t } = useTranslation()
  return (
    <div className="flex max-w-xl flex-col items-start gap-4">
      <PageHeading title={t('pages.start.title')} />
      <p className="text-lg">{t('pages.start.lead')}</p>
      <p className="text-muted-foreground text-base">{t('app.simulated')}</p>
      <p className="text-muted-foreground text-base">{t('pages.start.soon')}</p>
      <Button asChild>
        <Link to="/floor">{t('pages.start.open')}</Link>
      </Button>
    </div>
  )
}
