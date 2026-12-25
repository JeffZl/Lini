import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useNavigate } from 'react-router'
import { Notice } from '@/components/states/Notice'
import { PageHeading } from '@/components/states/PageHeading'
import { PageLoading } from '@/components/states/PageLoading'
import { Button } from '@/components/ui/button'
import { leaveRun, saveFactory } from '@/features/run/client'
import type { Blueprint } from '@/templates/custom'
import { BuilderFloor } from './BuilderFloor'
import { ProblemList } from './ProblemList'
import { readCode, type Read } from './share'
import { useDrawingText } from './useDrawing'

/** Opens the factory in a link. Nothing is kept until the visitor asks for it. */
export function SharedPage() {
  const { t } = useTranslation()
  const { hash } = useLocation()
  const [read, setRead] = useState<{ hash: string; result: Read }>()

  useEffect(() => {
    leaveRun()
    let wanted = true
    void readCode(hash.slice(1)).then((result) => {
      if (wanted) setRead({ hash, result })
    })
    return () => {
      wanted = false
    }
  }, [hash])

  if (read?.hash !== hash) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeading title={t('pages.shared.title')} />
        <PageLoading />
      </div>
    )
  }
  if ('problem' in read.result) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeading title={t('pages.shared.title')} />
        <Notice
          kind="error"
          title={t('builder.sharing.broken')}
          detail={t(`builder.sharing.reason.${read.result.problem}`)}
          action={
            <Button asChild>
              <Link to="/">{t('pages.more.start')}</Link>
            </Button>
          }
        />
      </div>
    )
  }
  return <Received key={read.result.blueprint.id} blueprint={read.result.blueprint} />
}

function Received({ blueprint }: { blueprint: Blueprint }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const text = useDrawingText(blueprint)
  const [refused, setRefused] = useState<string>()

  const keep = async () => {
    const result = await saveFactory(blueprint)
    if (result.ok || result.reason === 'notStored') void navigate(`/builder/${blueprint.id}`)
    else setRefused(t(`refusal.${result.reason}`))
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <PageHeading title={blueprint.name.trim() || t('pages.shared.title')} />
        <p className="max-w-prose text-base">{t('builder.sharing.received')}</p>
      </div>
      <Button className="self-start" onClick={() => void keep()}>
        {t('builder.sharing.keep')}
      </Button>
      {refused && <p role="alert">{refused}</p>}
      <BuilderFloor blueprint={blueprint} text={text} />
      <ProblemList text={text} />
    </div>
  )
}
