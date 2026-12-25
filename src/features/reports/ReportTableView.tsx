import { DownloadIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { Oee } from '@/model/report'
import type { ReportTable } from './tables'

interface ReportTableViewProps {
  table: ReportTable
  onDownload: () => void
  onOpenDay: (day: number) => void
  renderOee: (oee: Oee, column: number) => ReactNode
  children?: ReactNode
  empty?: string
}

/** A titled table that can be saved as a file. */
export function ReportTableView(props: ReportTableViewProps) {
  const { table, onDownload, onOpenDay, renderOee, children, empty } = props
  const { t } = useTranslation()
  const { title, note, columns, rows } = table
  // The names stay in sight while a wide table scrolls.
  const pinned = table.id === 'machines' && 'bg-card sticky left-0 min-w-24'
  return (
    <section className="bg-card flex min-w-0 flex-col gap-3 rounded-md border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {rows.length > 0 && (
          <Button variant="outline" onClick={onDownload}>
            <DownloadIcon aria-hidden />
            <span className="sr-only">{t('report.download')} </span>
            {t('report.csv')}
            <span className="sr-only"> {title}</span>
          </Button>
        )}
      </div>
      {children}
      {note && rows.length > 0 && <p className="text-muted-foreground">{note}</p>}
      {rows.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        // It may scroll sideways on a phone, so the keyboard must be able to reach it.
        <div role="region" aria-label={title} tabIndex={0} className="overflow-x-auto">
          <table className={cn('w-full text-sm', table.id === 'machines' && 'min-w-2xl')}>
            <TableHeader>
              <TableRow>
                {columns.map(({ label, numeric }) => (
                  <TableHead
                    key={label}
                    scope="col"
                    className={cn(
                      'text-muted-foreground px-2 whitespace-normal first:pl-0 last:pr-0',
                      numeric ? 'text-right' : pinned,
                    )}
                  >
                    {label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ key, cells, day }) => (
                <TableRow key={key}>
                  {cells.map(({ text, oee }, index) =>
                    index === 0 ? (
                      <TableHead
                        key={index}
                        scope="row"
                        className={cn(
                          'pl-0 font-normal whitespace-normal',
                          day === undefined ? 'py-2' : 'py-0',
                          pinned,
                        )}
                      >
                        {day === undefined ? (
                          text
                        ) : (
                          <Button
                            variant="link"
                            className="px-0 font-normal underline lg:pointer-fine:px-0"
                            onClick={() => onOpenDay(day)}
                          >
                            {text}
                          </Button>
                        )}
                      </TableHead>
                    ) : (
                      <TableCell
                        key={index}
                        className={cn('text-right font-mono last:pr-0', oee && 'py-0')}
                      >
                        {oee ? renderOee(oee, index) : text}
                      </TableCell>
                    ),
                  )}
                </TableRow>
              ))}
            </TableBody>
          </table>
        </div>
      )}
    </section>
  )
}
