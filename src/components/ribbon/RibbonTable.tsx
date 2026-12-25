import { useTranslation } from 'react-i18next'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useFormat } from '@/lib/useFormat'
import { stopsInChain, type RibbonMachine, type StopChain } from './ribbon'

interface RibbonTableProps {
  machines: readonly RibbonMachine[]
  chains: readonly StopChain[]
  start: number
  now: number
}

/** The ribbon in words. Running time is left out, because only stops need reading. */
export function RibbonTable({ machines, chains, start, now }: RibbonTableProps) {
  const { t } = useTranslation()
  const format = useFormat()

  const causeOf = (chainId: string | undefined) => {
    const chain = chains.find(({ id }) => id === chainId)
    if (!chain) return undefined
    return stopsInChain(machines, chain.id).find(({ segment }) => segment.id === chain.causeId)
  }

  return (
    <Table>
      <TableCaption className="mt-0 mb-2 caption-top text-left">
        {t('ribbon.label', { start: format.time(start), end: format.time(now) })}
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>{t('ribbon.columns.machine')}</TableHead>
          <TableHead>{t('ribbon.columns.state')}</TableHead>
          <TableHead className="text-right">{t('ribbon.columns.start')}</TableHead>
          <TableHead className="text-right">{t('ribbon.columns.end')}</TableHead>
          <TableHead className="text-right">{t('ribbon.columns.length')}</TableHead>
          <TableHead>{t('ribbon.columns.cause')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {machines.flatMap((machine) =>
          machine.segments
            .filter(({ state }) => state !== 'running')
            .map((segment) => (
              <TableRow key={segment.id}>
                <TableHead scope="row">{machine.name}</TableHead>
                <TableCell>{t(`state.name.${segment.state}`)}</TableCell>
                <TableCell className="text-right font-mono">{format.time(segment.start)}</TableCell>
                <TableCell className="text-right">
                  {segment.end === now ? (
                    t('ribbon.ongoing')
                  ) : (
                    <span className="font-mono">{format.time(segment.end)}</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {format.minutes(segment.end - segment.start)}
                </TableCell>
                <TableCell>{causeOf(segment.chainId ?? undefined)?.machine.name ?? '-'}</TableCell>
              </TableRow>
            )),
        )}
      </TableBody>
    </Table>
  )
}
