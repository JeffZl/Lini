import { useTranslation } from 'react-i18next'
import { StateBadge } from '@/components/floor/StateBadge'
import { cn } from '@/lib/utils'
import { useFormat } from '@/lib/useFormat'
import { mainStops, stopsInChain, type RibbonMachine, type StopChain } from './ribbon'

interface ChainListProps {
  machines: readonly RibbonMachine[]
  chains: readonly StopChain[]
  selectedChainId?: string | undefined
  onSelectChain: (chainId: string | undefined) => void
}

/**
 * The same choice as tapping the ribbon, for keyboards, screen readers and
 * stops too thin to tap. The chosen chain tells its story in time order.
 */
export function ChainList({ machines, chains, selectedChainId, onSelectChain }: ChainListProps) {
  const { t } = useTranslation()
  const format = useFormat()
  const started = chains.filter((chain) => stopsInChain(machines, chain.id).length > 0)

  return (
    <section className="@container flex flex-col gap-2">
      <h3 className="text-base font-semibold">{t('ribbon.chains')}</h3>
      {started.length === 0 && <p className="text-muted-foreground">{t('ribbon.noChains')}</p>}
      <ul className="divide-y border-y empty:hidden">
        {started.map((chain) => {
          const stops = mainStops(machines, chain.id).sort(
            (a, b) => a.segment.start - b.segment.start,
          )
          const cause = stops.find(({ segment }) => segment.id === chain.causeId)
          const first = cause ?? stops[0]
          if (!first) return null
          const selected = chain.id === selectedChainId
          return (
            <li key={chain.id}>
              <button
                type="button"
                aria-expanded={selected}
                onClick={() => onSelectChain(selected ? undefined : chain.id)}
                className={cn(
                  'hover:bg-accent flex min-h-11 w-full flex-wrap items-center gap-x-4 gap-y-1 px-2 py-2 text-left -outline-offset-2',
                  selected && 'bg-accent',
                )}
              >
                <span className="font-mono">{format.time(first.segment.start)}</span>
                <span className="font-semibold">
                  {cause
                    ? t('ribbon.chainTitle', { machine: cause.machine.name, reason: chain.reason })
                    : chain.reason}
                </span>
                <span className="text-muted-foreground">
                  {t('ribbon.affectedCount', { value: cause ? stops.length - 1 : stops.length })}
                </span>
              </button>
              {selected && (
                <ol className="flex flex-col gap-1 px-2 pt-1 pb-3">
                  {stops.map(({ machine, segment }) => (
                    <li
                      key={segment.id}
                      className="grid min-h-8 grid-cols-[1fr_auto] items-center gap-x-4 @md:grid-cols-[10rem_9rem_1fr]"
                    >
                      <span className="font-medium">{machine.name}</span>
                      <StateBadge state={segment.state} />
                      <span className="text-muted-foreground @max-md:col-span-2 @max-md:pb-1">
                        {segment.id === chain.causeId
                          ? t('ribbon.cause')
                          : segment.start === first.segment.start
                            ? t('ribbon.sameTime')
                            : t('ribbon.after', {
                                delay: format.minutes(segment.start - first.segment.start),
                              })}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
