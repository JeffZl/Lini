import { FastForwardIcon, PauseIcon, PlayIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useAct } from '@/features/run/useRun'
import { cn } from '@/lib/utils'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import { speeds } from '@/model/run'
import type { Snapshot } from '@/worker/messages'

/** The simulated clock and everything that changes how fast it runs. */
export function RunControls({ live, steady }: { live: Snapshot; steady: Snapshot }) {
  const { t } = useTranslation()
  const message = useMessage()
  const format = useFormat()
  const { send, problem } = useAct()
  const { paused, readOnly, speed, resumesAt, shift } = live

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
        <div>
          <p className="text-muted-foreground">
            {t('run.day', { day: format.day(steady.time), shift: message(shift.name) })}
          </p>
          <p className="flex items-center gap-3">
            <span
              className={cn(
                'font-mono text-xl font-medium',
                (paused || readOnly) && 'text-muted-foreground',
              )}
              data-testid="clock"
            >
              {format.time(steady.time)}
            </span>
            {paused && (
              <span className="bg-foreground text-background rounded-sm px-2 py-0.5 font-semibold">
                {t('run.paused')}
              </span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={paused ? 'default' : 'outline'}
            disabled={readOnly}
            onClick={() => void send({ type: 'setPaused', paused: !paused })}
          >
            {paused ? <PlayIcon aria-hidden /> : <PauseIcon aria-hidden />}
            {paused ? t('run.resume') : t('run.pause')}
          </Button>
          <div role="group" aria-label={t('run.speedLabel')} className="flex">
            {speeds.map((option, index) => (
              <Button
                key={option}
                variant="outline"
                aria-pressed={speed === option}
                disabled={readOnly}
                className={cn(
                  'min-w-11 rounded-none px-3 font-mono',
                  index > 0 && 'border-l-0',
                  index === 0 && 'rounded-l-md',
                  index === speeds.length - 1 && 'rounded-r-md',
                  speed === option &&
                    'bg-foreground text-background hover:bg-foreground/90 hover:text-background',
                )}
                onClick={() => void send({ type: 'setSpeed', speed: option })}
              >
                {t('run.speed', { value: option })}
              </Button>
            ))}
          </div>
        </div>
      </div>
      {resumesAt !== null && (
        <div className="flex flex-wrap items-center gap-3">
          <p>
            {t(resumesAt < shift.end ? 'run.onBreak' : 'run.offShift', {
              time: format.time(resumesAt),
            })}
          </p>
          <Button
            variant="outline"
            disabled={readOnly || paused}
            onClick={() => void send({ type: 'skipIdle' })}
          >
            <FastForwardIcon aria-hidden />
            {t(resumesAt < shift.end ? 'run.skipBreak' : 'run.skipNight')}
          </Button>
        </div>
      )}
      {problem && <p role="alert">{problem}</p>}
    </div>
  )
}
