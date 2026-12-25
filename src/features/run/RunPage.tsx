import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Notice } from '@/components/states/Notice'
import { PageHeading } from '@/components/states/PageHeading'
import { PageLoading } from '@/components/states/PageLoading'
import { Button } from '@/components/ui/button'
import { ChallengePanel } from '@/features/challenges/ChallengePanel'
import { findTemplate, type Template } from '@/templates'
import type { History, Ledger, Snapshot } from '@/worker/messages'
import { factoryOfTab, openRun } from './client'
import { useFactoryText, type FactoryText } from './factory'
import { RunNotices } from './RunNotices'
import { useRun } from './useRun'

export interface RunData {
  template: Template
  /** States, up to four times a second. */
  live: Snapshot
  /** Numbers, once a second. */
  steady: Snapshot
  history: History
  ledger: Ledger
  text: FactoryText
}

interface RunPageProps {
  title: string
  /** Leave the heading to the page, once there is a run to show. */
  ownHeading?: boolean
  children: (data: RunData) => ReactNode
}

/** What every page about a running factory shows while there is none. */
export function RunPage({ title, ownHeading = false, children }: RunPageProps) {
  const { t } = useTranslation()
  const { status, live, steady, history, ledger, drawn } = useRun()
  const template = live && (drawn?.id === live.factoryId ? drawn : findTemplate(live.factoryId))
  const factoryId = factoryOfTab()

  if (status.phase === 'crashed') {
    return (
      <Page title={title}>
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
      </Page>
    )
  }
  if (status.phase === 'closed') {
    return (
      <Page title={title}>
        <Notice
          title={t('run.none.title')}
          detail={status.reason ? t(`refusal.${status.reason}`) : t('run.none.detail')}
          action={
            <Button asChild>
              <Link to="/">{t('pages.more.start')}</Link>
            </Button>
          }
        />
      </Page>
    )
  }
  if (!template || !steady || !history || !ledger) {
    return (
      <Page title={title}>
        <PageLoading />
      </Page>
    )
  }
  const content = (
    <WithText
      {...{ template, live, steady, history, ledger }}
      key={`${template.id}-${template.version}`}
    >
      {children}
    </WithText>
  )
  if (ownHeading) return content
  return (
    <Page title={title}>
      <RunNotices live={live} />
      <ChallengePanel status={ledger.challenge} live={live} short />
      {content}
    </Page>
  )
}

const Page = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex flex-col gap-4">
    <PageHeading title={title} />
    {children}
  </div>
)

function WithText({
  children,
  ...data
}: Omit<RunData, 'text'> & { children: RunPageProps['children'] }) {
  const text = useFactoryText(data.template)
  return children({ ...data, text })
}
