import { useTranslation } from 'react-i18next'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import type { FactoryText } from '@/features/run/factory'
import { useFormat } from '@/lib/useFormat'
import { cn } from '@/lib/utils'
import type { Oee } from '@/model/report'
import type { Template } from '@/templates'
import { OeeBreakdown } from './OeeBreakdown'

interface OeeValueProps {
  oee: Oee
  /** What it covers, such as "this shift". */
  scope: string
  template: Template
  text: FactoryText
  className?: string
}

/** An OEE number. Tapping it shows how it was worked out. */
export function OeeValue({ oee, scope, template, text, className }: OeeValueProps) {
  const { t } = useTranslation()
  const format = useFormat()
  return (
    <Dialog>
      <DialogTrigger
        className={cn(
          'inline-flex min-h-11 min-w-11 items-center font-mono underline decoration-dotted decoration-1 underline-offset-4 lg:pointer-fine:min-h-9',
          className,
        )}
      >
        {format.share(oee.value)}
        <span className="sr-only"> {t('oee.open', { scope })}</span>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t('oee.title', { scope })}</DialogTitle>
        <DialogDescription>
          {t('oee.about', { machine: text.machineName(template.bottleneck) })}
        </DialogDescription>
        <OeeBreakdown oee={oee} template={template} text={text} />
      </DialogContent>
    </Dialog>
  )
}
