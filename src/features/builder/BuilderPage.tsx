import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Notice } from '@/components/states/Notice'
import { PageHeading } from '@/components/states/PageHeading'
import { Button } from '@/components/ui/button'
import { leaveRun, saveFactory } from '@/features/run/client'
import { useMessage } from '@/lib/useMessage'
import { useScreen } from '@/lib/useScreen'
import { templates } from '@/templates'
import { copyFactory, type Blueprint } from '@/templates/custom'
import { startOf } from './edit'
import { newId, readFile, type ReadProblem } from './share'

/** Where a new factory begins: empty, as a copy, or from a file. */
export function BuilderPage() {
  const { t } = useTranslation()
  const message = useMessage()
  const navigate = useNavigate()
  const screen = useScreen()
  const picker = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string>()
  useEffect(leaveRun, [])

  const begin = async (blueprint: Blueprint) => {
    const result = await saveFactory(blueprint)
    // Without storage it still works until the page is closed. The editor says so.
    if (!result.ok && result.reason !== 'notStored') setProblem(t(`refusal.${result.reason}`))
    else void navigate(`/builder/${blueprint.id}`)
  }
  const empty = (): Blueprint => ({
    format: 1,
    id: newId(),
    version: 1,
    name: t('builder.newName'),
    products: [{ name: t('builder.newProduct'), margin: 5000 }],
    machines: [],
  })
  const open = async (file: File | undefined) => {
    if (!file) return
    const read = await readFile(file)
    if ('problem' in read) setProblem(readProblem(read.problem))
    else await begin(read.blueprint)
  }
  const readProblem = (reason: ReadProblem) => t(`builder.sharing.reason.${reason}`)

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageHeading title={t('pages.builder.title')} />
      {problem && <Notice kind="error" title={t('builder.sharing.broken')} detail={problem} />}
      {screen === 'phone' ? (
        <p className="max-w-prose text-base">{t('builder.phone')}</p>
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">{t('builder.choose')}</h2>
          <div className="bg-card divide-y rounded-md border">
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <h3 className="text-base font-semibold">{t('builder.empty')}</h3>
                <p className="text-muted-foreground">{t('builder.emptyAbout')}</p>
              </div>
              <Button onClick={() => void begin(empty())}>{t('builder.empty')}</Button>
            </div>
            <div className="flex flex-col gap-3 p-4">
              <p className="text-muted-foreground">{t('builder.copyAbout')}</p>
              <div className="flex flex-wrap gap-2">
                {templates.map((template) => {
                  const name = message(template.name)
                  return (
                    <Button
                      key={template.id}
                      variant="outline"
                      onClick={() =>
                        void begin(
                          copyFactory(
                            template,
                            newId(),
                            t('builder.copyName', { name }).slice(0, 40),
                            message,
                            startOf,
                          ),
                        )
                      }
                    >
                      {t('builder.copyOf', { name })}
                    </Button>
                  )
                })}
              </div>
            </div>
          </div>
        </section>
      )}
      <section className="flex flex-col items-start gap-3">
        <p className="text-muted-foreground">{t('builder.openAbout')}</p>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={({ target }) => {
            void open(target.files?.[0])
            target.value = ''
          }}
        />
        <Button variant="outline" onClick={() => picker.current?.click()}>
          {t('builder.openFile')}
        </Button>
      </section>
    </div>
  )
}
