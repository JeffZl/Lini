import { CopyIcon, DownloadIcon, Share2Icon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/Field'
import { download } from '@/features/reports/csv'
import type { Blueprint } from '@/templates/custom'
import { longestLink, toCode, toText } from './share'

export function ShareDialog({ blueprint }: { blueprint: Blueprint }) {
  const { t } = useTranslation()
  const [link, setLink] = useState<string>()
  const [copied, setCopied] = useState<'yes' | 'failed'>()

  const prepare = async (open: boolean) => {
    if (!open) return
    setLink(undefined)
    setCopied(undefined)
    setLink(`${location.origin}/shared#${await toCode(blueprint)}`)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link ?? '')
      setCopied('yes')
    } catch {
      setCopied('failed')
    }
  }
  const tooLong = link !== undefined && link.length > longestLink

  return (
    <Dialog onOpenChange={(open) => void prepare(open)}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Share2Icon aria-hidden />
          {t('builder.share')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t('builder.sharing.title')}</DialogTitle>
        <DialogDescription>{t('builder.sharing.about')}</DialogDescription>
        {tooLong ? (
          <p>{t('builder.sharing.tooLong')}</p>
        ) : (
          <Field label={t('builder.sharing.link')}>
            <Input readOnly value={link ?? ''} onFocus={({ target }) => target.select()} />
          </Field>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {!tooLong && (
            <Button disabled={!link} onClick={() => void copy()}>
              <CopyIcon aria-hidden />
              {t('builder.sharing.copy')}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => download('lini-factory.json', toText(blueprint), 'application/json')}
          >
            <DownloadIcon aria-hidden />
            {t('builder.sharing.download')}
          </Button>
          <p role="status">
            {copied &&
              t(copied === 'yes' ? 'builder.sharing.copied' : 'builder.sharing.copyFailed')}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
