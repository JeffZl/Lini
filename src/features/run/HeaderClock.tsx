import { PauseIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useFormat } from '@/lib/useFormat'
import { useRun } from './useRun'

/** The simulated time and speed on every page while a factory runs. */
export function HeaderClock() {
  const { t } = useTranslation()
  const format = useFormat()
  const { steady } = useRun()
  if (!steady) return null
  return (
    <Link
      to="/floor"
      className="flex min-h-11 items-center gap-1 px-1 font-mono md:gap-2 md:px-2 text-sm"
    >
      <span className="sr-only">{t('run.clock')} </span>
      <span className={steady.paused ? 'text-muted-foreground' : undefined}>
        {`${format.time(steady.time)} `}
      </span>
      {steady.paused ? (
        <>
          <PauseIcon className="size-4" aria-hidden />
          <span className="sr-only">{t('run.paused')}</span>
        </>
      ) : (
        <span className="text-muted-foreground max-md:sr-only">
          {t('run.speed', { value: steady.speed })}
        </span>
      )}
    </Link>
  )
}
