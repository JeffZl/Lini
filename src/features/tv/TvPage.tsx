import { MinimizeIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { RunPage } from '@/features/run/RunPage'
import { cn } from '@/lib/utils'
import { TvView } from './TvView'

const quietAfter = 4000

/** The floor for a wall display: large, and without anything to operate. */
export function TvPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const awake = useAwake()

  useEffect(() => {
    const leave = () => void navigate('/floor')
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') leave()
    }
    // Leaving full screen in any way is the way back. Browsers keep Escape to themselves then.
    const onFullscreen = () => {
      if (!document.fullscreenElement) leave()
    }
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFullscreen)
    const letSleep = keepScreenOn()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onFullscreen)
      letSleep()
      // Not when React only runs this effect again.
      if (location.pathname !== '/tv' && document.fullscreenElement)
        void document.exitFullscreen().catch(() => undefined)
    }
  }, [navigate])

  return (
    <main className={cn('min-h-svh', !awake && 'cursor-none')}>
      <RunPage title={t('pages.tv.title')} ownHeading>
        {(data) => <TvView {...data} />}
      </RunPage>
      <Button
        variant="outline"
        className={cn(
          'fixed right-4 bottom-4 z-10 transition-opacity focus-visible:opacity-100',
          !awake && 'opacity-0',
        )}
        onClick={() => void navigate('/floor')}
      >
        <MinimizeIcon aria-hidden />
        {t('tv.leave')}
      </Button>
    </main>
  )
}

/** The way out shows at first, and again whenever somebody touches the screen or mouse. */
function useAwake() {
  const [awake, setAwake] = useState(true)
  useEffect(() => {
    let timer = window.setTimeout(() => setAwake(false), quietAfter)
    const wake = () => {
      setAwake(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setAwake(false), quietAfter)
    }
    window.addEventListener('pointermove', wake)
    window.addEventListener('pointerdown', wake)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('pointerdown', wake)
    }
  }, [])
  return awake
}

/** Browsers let go of the lock when the page is hidden, so it is asked for again. */
function keepScreenOn() {
  let lock: WakeLockSentinel | undefined
  let over = false
  const ask = async () => {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return
    try {
      const granted = await navigator.wakeLock.request('screen')
      if (over) void granted.release()
      else lock = granted
    } catch {
      // Low battery, for example. The display then follows its own settings.
    }
  }
  const onVisible = () => void ask()
  document.addEventListener('visibilitychange', onVisible)
  void ask()
  return () => {
    over = true
    document.removeEventListener('visibilitychange', onVisible)
    void lock?.release()
  }
}
