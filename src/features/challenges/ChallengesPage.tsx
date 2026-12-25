import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { PageHeading } from '@/components/states/PageHeading'
import { Button } from '@/components/ui/button'
import { leaveRun, loadHome, openRun, type Home } from '@/features/run/client'
import type { Challenge } from '@/model/challenge'
import { challenges } from '@/templates/challenges'
import { readBest, type Best } from './best'
import { useChallengeText } from './useChallengeText'

export function ChallengesPage() {
  const { t } = useTranslation()
  const [home, setHome] = useState<Home>()
  const [best] = useState(readBest)

  useEffect(() => {
    leaveRun()
    let wanted = true
    void loadHome().then((loaded) => {
      if (wanted) setHome(loaded)
    })
    return () => {
      wanted = false
    }
  }, [])

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div className="flex max-w-2xl flex-col gap-2">
        <PageHeading title={t('pages.challenges.title')} />
        <p className="text-base">{t('challenge.about')}</p>
        <p className="text-muted-foreground">{t('challenge.scoring')}</p>
      </div>
      <ul className="bg-card divide-y rounded-md border">
        {challenges.map((challenge) => (
          <Item
            key={challenge.id}
            challenge={challenge}
            best={best[challenge.id]}
            ready={home !== undefined}
            hasRun={home?.saves.some(({ factoryId }) => factoryId === challenge.factoryId) ?? false}
          />
        ))}
      </ul>
    </div>
  )
}

interface ItemProps {
  challenge: Challenge
  best: Best[string] | undefined
  ready: boolean
  hasRun: boolean
}

function Item({ challenge, best, ready, hasRun }: ItemProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const text = useChallengeText(challenge)
  const start = () => {
    void openRun(challenge.factoryId, 'new', { challengeId: challenge.id })
    void navigate('/floor')
  }
  return (
    <li className="grid gap-x-6 gap-y-3 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{text.name}</h2>
        <p className="text-muted-foreground">{text.factory}</p>
        <p className="max-w-prose">{text.about}</p>
        <p className="max-w-prose font-medium">{text.goal}</p>
        <p className="text-muted-foreground">
          {best
            ? t(best.reached ? 'challenge.bestReached' : 'challenge.best', { value: best.total })
            : t('challenge.notTried')}
        </p>
      </div>
      <div className="flex flex-col items-start gap-2 md:max-w-48">
        <Button variant="outline" disabled={!ready} onClick={start}>
          {t('challenge.start')}
          <span className="sr-only"> {text.name}</span>
        </Button>
        {hasRun && (
          <p className="text-muted-foreground text-xs">
            {t('challenge.replaces', { name: text.factory })}
          </p>
        )}
      </div>
    </li>
  )
}
