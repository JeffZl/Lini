import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { RibbonPreview } from '@/components/ribbon/RibbonPreview'
import { Notice } from '@/components/states/Notice'
import { PageHeading } from '@/components/states/PageHeading'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { leaveRun, loadHome, openRun, type Home } from '@/features/run/client'
import { useRun } from '@/features/run/useRun'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import { useScreen } from '@/lib/useScreen'
import { templates } from '@/templates'

export function StartPage() {
  const { t } = useTranslation()
  const message = useMessage()
  const format = useFormat()
  const navigate = useNavigate()
  const { status } = useRun()
  const [home, setHome] = useState<Home>()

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

  const open = (factoryId: string, mode: 'continue' | 'new') => () => {
    void openRun(factoryId, mode)
    void navigate('/floor')
  }
  const latest = home?.saves[0]
  const nameOf = (factoryId: string) =>
    home?.custom.find(({ id }) => id === factoryId)?.name ?? message(`factory.${factoryId}.name`)

  return (
    <div className="flex max-w-5xl flex-col gap-8">
      <div className="flex max-w-2xl flex-col gap-2">
        <PageHeading title={t('pages.start.title')} />
        <p className="text-lg">{t('pages.start.lead')}</p>
        <p className="text-muted-foreground text-base">{t('app.simulated')}</p>
      </div>

      {status.phase === 'crashed' && (
        <Notice
          kind="error"
          title={t('run.crashed.title')}
          detail={t('pages.error.detail')}
          action={<Button onClick={() => location.reload()}>{t('pages.error.action')}</Button>}
        />
      )}

      {latest && (
        <section className="bg-card border-foreground flex flex-wrap items-center justify-between gap-4 rounded-md border p-4">
          <div>
            <h2 className="text-lg font-semibold">{nameOf(latest.factoryId)}</h2>
            <p className="text-muted-foreground">
              {t('pages.start.savedAt', {
                day: format.day(latest.time),
                time: format.time(latest.time),
              })}
            </p>
          </div>
          <Button onClick={open(latest.factoryId, 'continue')}>{t('pages.start.continue')}</Button>
        </section>
      )}

      {templates.map(({ id, name, machines }) => {
        const preview = home?.previews[id]
        const saved = home?.saves.some(({ factoryId }) => factoryId === id)
        return (
          <section
            key={id}
            className="bg-card grid gap-6 rounded-md border p-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:p-6"
          >
            <div className="flex flex-col items-start gap-3">
              <h2 className="text-xl font-semibold">{message(name)}</h2>
              <p className="text-base">{message(`factory.${id}.about`)}</p>
              <Button
                variant={latest ? 'outline' : 'default'}
                className="mt-auto"
                disabled={!home}
                onClick={open(id, 'new')}
              >
                {saved ? t('pages.start.startOver') : t('pages.start.start')}
                <span className="sr-only"> {message(name)}</span>
              </Button>
            </div>
            <figure className="flex flex-col gap-2">
              {preview ? (
                <RibbonPreview
                  start={preview.shift.start}
                  end={preview.shift.end}
                  machines={preview.machines.map(({ machineId, segments }) => ({
                    id: machineId,
                    name: message(machines.find((machine) => machine.id === machineId)?.name ?? ''),
                    segments: segments.map((segment) => ({
                      ...segment,
                      end: segment.end ?? preview.shift.end,
                    })),
                  }))}
                />
              ) : (
                <Skeleton className="h-40 w-full" />
              )}
              <figcaption className="text-muted-foreground">
                {t('pages.start.previewCaption')}
              </figcaption>
            </figure>
          </section>
        )
      })}

      <section className="flex flex-col items-start gap-3">
        <h2 className="text-lg font-semibold">{t('pages.challenges.title')}</h2>
        <p className="text-muted-foreground text-base">{t('challenge.about')}</p>
        <Button asChild variant="outline">
          <Link to="/challenges">{t('challenge.choose')}</Link>
        </Button>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">{t('pages.start.own')}</h2>
        <p className="text-muted-foreground text-base">{t('pages.start.ownAbout')}</p>
        {home && home.custom.length > 0 && (
          <ul className="bg-card divide-y rounded-md border">
            {home.custom.map(({ id, name, machines }) => (
              <OwnFactory
                key={id}
                id={id}
                name={name}
                machines={machines.length}
                onStart={open(id, 'new')}
              />
            ))}
          </ul>
        )}
        <Button asChild variant="outline" className="self-start">
          <Link to="/builder">{t('pages.start.build')}</Link>
        </Button>
      </section>
    </div>
  )
}

interface OwnFactoryProps {
  id: string
  name: string
  machines: number
  onStart: () => void
}

function OwnFactory({ id, name, machines, onStart }: OwnFactoryProps) {
  const { t } = useTranslation()
  const isPhone = useScreen() === 'phone'
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <h3 className="text-base font-semibold break-words">{name}</h3>
        <p className="text-muted-foreground">{t('builder.machines', { value: machines })}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={machines === 0} onClick={onStart}>
          {t('pages.start.start')}
          <span className="sr-only"> {name}</span>
        </Button>
        <Button asChild variant="outline">
          <Link to={`/builder/${id}`}>
            {t(isPhone ? 'pages.start.view' : 'pages.start.edit')}
            <span className="sr-only"> {name}</span>
          </Link>
        </Button>
      </div>
    </li>
  )
}
