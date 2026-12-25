import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { Template } from '@/templates'
import { openRun } from '@/features/run/client'
import { useAct } from '@/features/run/useRun'
import { cn } from '@/lib/utils'
import { useMessage } from '@/lib/useMessage'
import type { Command } from '@/model/commands'
import type { Snapshot } from '@/worker/messages'

interface SimulatorPanelProps {
  template: Template
  live: Snapshot
  /** Its problems are the same for everyone, so none can be added. */
  inChallenge: boolean
  onProblem: () => void
  onRestart: () => void
}

const powerCut = 10 * 60
const materialDelay = 30 * 60

/** Belongs to the demo, not to the factory: this is where a visitor breaks things. */
export function SimulatorPanel(props: SimulatorPanelProps) {
  const { template, live, inChallenge, onProblem, onRestart } = props
  const { t } = useTranslation()
  const message = useMessage()
  const { send, problem } = useAct()
  const disabled = live.paused || live.readOnly

  const cause = async (command: Command) => {
    if (await send({ type: 'command', command })) onProblem()
  }

  if (inChallenge) {
    return (
      <div className="flex flex-col gap-4">
        <p>{t('refusal.inChallenge')}</p>
        <Restart live={live} onRestart={onRestart} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {live.paused && <p className="text-muted-foreground">{t('refusal.paused')}</p>}
      {problem && !live.paused && <p role="alert">{problem}</p>}
      <div className="grid gap-x-3 gap-y-4 md:max-lg:grid-cols-[repeat(auto-fit,minmax(8rem,1fr))]">
        {template.machines.map(({ id, name, faults }) => (
          <Group key={id} title={message(name)}>
            {faults.map((fault) => (
              <Button
                key={fault.id}
                variant="outline"
                className="md:max-lg:h-auto md:max-lg:min-h-11 md:max-lg:px-2 md:max-lg:whitespace-normal"
                disabled={disabled}
                onClick={() => void cause({ type: 'causeFault', machineId: id, faultId: fault.id })}
              >
                {message(fault.name)}
              </Button>
            ))}
          </Group>
        ))}
      </div>
      <Group wide title={t('simulator.wholeLine')}>
        <Button
          variant="outline"
          disabled={disabled}
          onClick={() => void cause({ type: 'cutPower', seconds: powerCut })}
        >
          {t('simulator.cutPower')}
        </Button>
        <Button
          variant="outline"
          disabled={disabled}
          onClick={() => void cause({ type: 'delayMaterial', seconds: materialDelay })}
        >
          {t('simulator.delayMaterial')}
        </Button>
      </Group>
      <Restart live={live} onRestart={onRestart} />
    </div>
  )
}

/** On tablets the machine groups are columns, in the same order as the line above them. */
const Group = ({
  title,
  wide,
  children,
}: {
  title: string
  wide?: boolean
  children: ReactNode
}) => (
  <div role="group" aria-label={title} className="flex flex-col gap-2">
    <h3 className="font-semibold">{title}</h3>
    <div className={cn('flex flex-wrap gap-2', !wide && 'md:max-lg:flex-col')}>{children}</div>
  </div>
)

/** Restarting throws the current run away, so it asks once. */
function Restart({ live, onRestart }: Pick<SimulatorPanelProps, 'live' | 'onRestart'>) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const restart = (seed?: number) => () => {
    onRestart()
    void openRun(live.factoryId, 'new', { seed })
  }
  return (
    <div className="flex flex-col items-start gap-2 border-t pt-4">
      <p className="text-muted-foreground">
        {t('simulator.seed')} <span className="text-foreground font-mono">{live.seed}</span>
      </p>
      {asking ? (
        <>
          <p>{t('simulator.restartWarning')}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={restart()}>{t('simulator.restartNew')}</Button>
            <Button variant="outline" onClick={restart(live.seed)}>
              {t('simulator.restartSame')}
            </Button>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              {t('simulator.keep')}
            </Button>
          </div>
        </>
      ) : (
        <Button variant="outline" disabled={live.readOnly} onClick={() => setAsking(true)}>
          {t('simulator.restart')}
        </Button>
      )}
    </div>
  )
}
