import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { openRun } from '@/features/run/client'
import { useFormat } from '@/lib/useFormat'
import type { Snapshot } from '@/worker/messages'

/** Things about the run as a whole that a visitor has to know. */
export function FloorNotices({ live }: { live: Snapshot }) {
  const { t } = useTranslation()
  const format = useFormat()
  const { readOnly, canContinue, saving, powerBackAt, materialAt, factoryId } = live
  return (
    <>
      {readOnly && (
        <Line>
          {canContinue ? t('run.otherTabClosed') : t('run.otherTab')}
          {canContinue && (
            <Button onClick={() => void openRun(factoryId, 'continue')}>{t('run.takeOver')}</Button>
          )}
        </Line>
      )}
      {!saving && <Line>{t('run.notSaving')}</Line>}
      {powerBackAt !== null && <Line>{t('run.powerOut', { time: format.time(powerBackAt) })}</Line>}
      {materialAt !== null && (
        <Line>{t('run.materialLate', { time: format.time(materialAt) })}</Line>
      )}
    </>
  )
}

const Line = ({ children }: { children: ReactNode }) => (
  <div
    role="status"
    className="bg-card border-foreground flex flex-wrap items-center gap-3 rounded-md border px-4 py-3 text-base"
  >
    {children}
  </div>
)
