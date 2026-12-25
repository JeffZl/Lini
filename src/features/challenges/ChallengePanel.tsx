import { CheckIcon, XIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { openRun } from '@/features/run/client'
import { useFormat } from '@/lib/useFormat'
import { fullMarks, type Challenge, type ChallengeStatus } from '@/model/challenge'
import { findChallenge } from '@/templates/challenges'
import type { Snapshot } from '@/worker/messages'
import { useChallengeText } from './useChallengeText'

interface ChallengePanelProps {
  status: ChallengeStatus | null
  live: Snapshot
  /** One line for the pages beside the floor. */
  short?: boolean
}

/** The goal while the shift goes on, and the score after it. */
export function ChallengePanel({ status, live, short = false }: ChallengePanelProps) {
  const challenge = status && findChallenge(status.id)
  if (!status || !challenge) return null
  if (short) return <Short {...{ challenge, status }} />
  return status.over ? (
    <Result {...{ challenge, status, live }} />
  ) : (
    <Going {...{ challenge, status }} />
  )
}

interface PartProps {
  challenge: Challenge
  status: ChallengeStatus
}

function Short({ challenge, status }: PartProps) {
  const { t } = useTranslation()
  const text = useChallengeText(challenge)
  return (
    <div className="bg-card flex flex-wrap items-center gap-x-4 rounded-md border px-4 py-1">
      <p className="font-medium">
        {status.over
          ? t(status.reached ? 'challenge.reachedTitle' : 'challenge.missedTitle', {
              name: text.name,
            })
          : t('challenge.current', { name: text.name })}
      </p>
      {status.over ? (
        <Button asChild variant="link" className="px-0">
          <Link to="/floor">{t('challenge.seeResult')}</Link>
        </Button>
      ) : (
        <p className="flex min-h-11 items-center">{text.progress(status)}</p>
      )}
    </div>
  )
}

function Going({ challenge, status }: PartProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const text = useChallengeText(challenge)
  return (
    <section className="bg-card flex flex-col gap-1 rounded-md border p-4">
      <h2 className="text-base font-semibold">{t('challenge.current', { name: text.name })}</h2>
      <p>
        {text.goal} {t('challenge.endsAt', { time: format.time(status.endsAt) })}
      </p>
      <p className="font-medium" data-testid="challenge-progress">
        {text.progress(status)}
      </p>
    </section>
  )
}

function Result({ challenge, status, live }: PartProps & { live: Snapshot }) {
  const { t } = useTranslation()
  const format = useFormat()
  const text = useChallengeText(challenge)
  const { points, reached, output, oee, cost } = status
  const Icon = reached ? CheckIcon : XIcon
  const parts = [
    { id: 'output', name: t('challenge.output'), value: text.finished(output) },
    { id: 'oee', name: t('oee.name'), value: format.share(oee) },
    { id: 'cost', name: t('challenge.cost'), value: format.rupiah(cost) },
  ] as const

  return (
    <section className="bg-card border-foreground flex flex-col gap-4 rounded-md border p-4">
      <div role="status">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Icon className="size-5 shrink-0" aria-hidden />
          {t(reached ? 'challenge.reachedTitle' : 'challenge.missedTitle', { name: text.name })}
        </h2>
        <p>{text.goal}</p>
        <p className="mt-2 text-xl font-semibold" data-testid="challenge-score">
          {t('challenge.score', { value: points.total })}
        </p>
      </div>
      <table className="w-full max-w-xl text-left">
        <thead>
          <tr className="border-b">
            <th className="py-2 pr-3 font-medium">{t('challenge.part')}</th>
            <th className="py-2 pr-3 text-right font-medium">{t('challenge.result')}</th>
            <th className="py-2 text-right font-medium">{t('challenge.points')}</th>
          </tr>
        </thead>
        <tbody>
          {parts.map(({ id, name, value }) => (
            <tr key={id} className="border-b">
              <th scope="row" className="py-2 pr-3 font-normal">
                {name}
              </th>
              <td className="py-2 pr-3 text-right font-mono">{value}</td>
              <td className="py-2 text-right font-mono">
                {t('challenge.outOf', { value: points[id], most: fullMarks[id] })}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={live.readOnly}
          onClick={() => void openRun(challenge.factoryId, 'new', { challengeId: challenge.id })}
        >
          {t('challenge.again')}
        </Button>
        <Button asChild variant="outline">
          <Link to="/challenges">{t('challenge.others')}</Link>
        </Button>
      </div>
      {live.paused && <p className="text-muted-foreground">{t('challenge.pausedAfter')}</p>}
    </section>
  )
}
