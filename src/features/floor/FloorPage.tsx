import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Notice } from '@/components/states/Notice'
import { PageHeading } from '@/components/states/PageHeading'
import { PageLoading } from '@/components/states/PageLoading'
import { Button } from '@/components/ui/button'
import { factoryOfTab, openRun } from '@/features/run/client'
import { useRun } from '@/features/run/useRun'
import { findTemplate } from '@/templates'
import { FloorView } from './FloorView'

export function FloorPage() {
  const { t } = useTranslation()
  const { status, live, steady, history } = useRun()
  const template = live && findTemplate(live.factoryId)

  if (status.phase === 'crashed') {
    const factoryId = factoryOfTab()
    return (
      <div className="flex flex-col gap-4">
        <PageHeading title={t('pages.floor.title')} />
        <Notice
          kind="error"
          title={t('run.crashed.title')}
          detail={t('run.crashed.detail')}
          action={
            factoryId && (
              <Button onClick={() => void openRun(factoryId, 'continue')}>
                {t('run.crashed.action')}
              </Button>
            )
          }
        />
      </div>
    )
  }

  if (status.phase === 'closed') {
    return (
      <div className="flex flex-col gap-4">
        <PageHeading title={t('pages.floor.title')} />
        <Notice
          title={t('run.none.title')}
          detail={status.reason ? t(`refusal.${status.reason}`) : t('run.none.detail')}
          action={
            <Button asChild>
              <Link to="/">{t('pages.more.start')}</Link>
            </Button>
          }
        />
      </div>
    )
  }

  if (!template || !steady || !history) {
    return (
      <>
        <PageHeading title={t('pages.floor.title')} />
        <PageLoading />
      </>
    )
  }
  return (
    <FloorView
      key={template.id}
      template={template}
      live={live}
      steady={steady}
      history={history}
    />
  )
}
