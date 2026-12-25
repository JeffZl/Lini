import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { RibbonPreview } from '@/components/ribbon/RibbonPreview'
import { Notice } from '@/components/states/Notice'
import { PageHeading } from '@/components/states/PageHeading'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { leaveRun, loadHome, openRun, type Home } from '@/features/run/client'
import { useRun } from '@/features/run/useRun'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import { templates } from '@/templates'
import { upcoming } from '@/templates/upcoming'
import { LineSketch } from './LineSketch'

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
            <h2 className="text-lg font-semibold">{message(`factory.${latest.factoryId}.name`)}</h2>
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

      <section>
        <h2 className="mb-2 text-lg font-semibold">{t('pages.start.soon')}</h2>
        <ul className="divide-y border-y">
          {upcoming.map(({ id, steps }) => (
            <li
              key={id}
              className="grid items-center gap-x-6 gap-y-1 py-3 md:grid-cols-[12rem_minmax(0,1fr)_10rem]"
            >
              <span className="text-base font-medium">{message(`factory.${id}.name`)}</span>
              <span className="text-muted-foreground">{message(`factory.${id}.about`)}</span>
              <LineSketch steps={steps} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
