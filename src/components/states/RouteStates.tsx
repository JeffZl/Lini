import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useRouteError } from 'react-router'
import { Button } from '@/components/ui/button'
import { Notice } from './Notice'
import { PageHeading } from './PageHeading'

export function NotFoundPage() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-4">
      <PageHeading title={t('pages.notFound.title')} />
      <p className="text-muted-foreground max-w-xl text-base">{t('pages.notFound.detail')}</p>
      <Button asChild className="self-start">
        <Link to="/">{t('pages.notFound.action')}</Link>
      </Button>
    </div>
  )
}

export function RouteErrorPage() {
  const { t } = useTranslation()
  const error = useRouteError()

  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <Notice
      kind="error"
      title={t('pages.error.title')}
      detail={t('pages.error.detail')}
      action={<Button onClick={() => location.reload()}>{t('pages.error.action')}</Button>}
    />
  )
}
