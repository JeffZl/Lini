import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import type { Oee } from '@/model/report'
import { outputOf, type Template } from '@/templates'

const lostStates = ['down', 'setup', 'starved', 'blocked'] as const

/** The calculation of an OEE number, with the values that went into it. */
export function OeeBreakdown({
  oee,
  template,
  text,
}: {
  oee: Oee
  template: Template
  text: FactoryText
}) {
  const { t } = useTranslation()
  const format = useFormat()
  const row = template.machines.findIndex(({ id }) => id === template.bottleneck)
  const pieces = outputOf(template, row)?.pieces ?? 1
  const amount = (value: number) => {
    const { amount: number, unit } = text.output(row, value)
    return `${number} ${unit}`
  }
  const running = format.length(oee.states.running)
  const lost = lostStates.filter((state) => oee.states[state] >= 30)
  const cycle = oee.total > 0 ? (oee.idealSeconds / oee.total) * pieces : 0

  return (
    <div className="flex flex-col">
      <Part
        name={t('oee.availability')}
        value={oee.availability}
        how={t('oee.how.availability', { running, planned: format.length(oee.planned) })}
      >
        {lost.length > 0 && (
          <p className="text-muted-foreground">
            {t('oee.lost')}{' '}
            {lost
              .map((state) => `${t(`state.name.${state}`)} ${format.length(oee.states[state])}`)
              .join(', ')}
          </p>
        )}
      </Part>
      <Part
        name={t('oee.performance')}
        value={oee.performance}
        how={
          oee.total > 0
            ? t('oee.how.performance', {
                total: amount(oee.total),
                cycle: format.number(cycle, cycle < 10 ? 2 : 0),
                running,
              })
            : t('oee.noOutput')
        }
      />
      <Part
        name={t('oee.quality')}
        value={oee.quality}
        how={
          oee.total > 0
            ? t('oee.how.quality', { good: amount(oee.good), total: amount(oee.total) })
            : t('oee.noOutput')
        }
      />
      <Part
        name={t('oee.name')}
        value={oee.value}
        how={[oee.availability, oee.performance, oee.quality].map(format.share).join(' × ')}
      />
      <p className="text-muted-foreground border-t pt-3">{t('oee.planned')}</p>
    </div>
  )
}

function Part(props: { name: string; value: number | null; how: string; children?: ReactNode }) {
  const format = useFormat()
  return (
    <section className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t py-3">
      <h3 className="text-base font-semibold">{props.name}</h3>
      <p className="font-mono text-base font-medium">{format.share(props.value)}</p>
      <div className="col-span-2 flex flex-col gap-1">
        <p>{props.how}</p>
        {props.children}
      </div>
    </section>
  )
}
