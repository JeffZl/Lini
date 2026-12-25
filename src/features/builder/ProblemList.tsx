import { CheckIcon, TriangleAlertIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { DrawingText } from './useDrawing'

/** Everything that keeps the factory from starting, or how fast it can run. */
export function ProblemList({
  text,
  onSelect,
}: {
  text: DrawingText
  onSelect?: (id: string) => void
}) {
  const { t } = useTranslation()
  const { problems, pace } = text
  if (problems.length === 0) {
    return (
      <div role="status" className="flex gap-2">
        <CheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div>
          <p className="font-medium">{t('builder.ready')}</p>
          <p className="text-muted-foreground max-w-prose">{pace}</p>
        </div>
      </div>
    )
  }
  return (
    <section className="bg-card flex flex-col gap-2 rounded-md border p-4">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <TriangleAlertIcon className="size-4" aria-hidden />
        <span role="status">{t('builder.problems', { value: problems.length })}</span>
      </h2>
      <ul className="flex flex-col divide-y">
        {problems.map(({ key, machineId, words }) => (
          <li key={key} className="flex flex-wrap items-center gap-x-3 py-1">
            {machineId !== null &&
              (onSelect ? (
                <Button
                  variant="link"
                  className="min-w-11 justify-start px-0"
                  onClick={() => onSelect(machineId)}
                >
                  {text.nameById(machineId)}
                </Button>
              ) : (
                <span className="font-medium">{text.nameById(machineId)}</span>
              ))}
            <span>{words}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
