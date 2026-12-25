import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { StatePatterns } from '@/components/floor/StatePatterns'
import { useElementWidth } from '@/lib/useElementWidth'
import { Segment } from './Segment'
import type { RibbonMachine } from './ribbon'

interface RibbonPreviewProps {
  machines: readonly RibbonMachine[]
  start: number
  end: number
  /** For screen readers. */
  label?: string
}

const rowHeight = 40

/** A whole shift at a glance, without controls. */
export function RibbonPreview({ machines, start, end, label }: RibbonPreviewProps) {
  const { t } = useTranslation()
  const patternId = useId()
  const [ref, width] = useElementWidth()
  const x = (time: number) => ((time - start) / (end - start)) * width
  const height = machines.length * rowHeight
  return (
    <div ref={ref} style={{ height }}>
      {width > 0 && (
        <svg role="img" aria-label={label ?? t('ribbon.preview')} width={width} height={height}>
          <StatePatterns id={patternId} />
          {machines.map((machine, row) => (
            <g key={machine.id}>
              <text x={0} y={row * rowHeight + 12} className="fill-muted-foreground text-xs">
                {machine.name}
              </text>
              {machine.segments.map((segment) => {
                const from = Math.max(segment.start, start)
                const to = Math.min(segment.end, end)
                if (to <= from) return null
                return (
                  <Segment
                    key={segment.id}
                    segment={segment}
                    x={x(from)}
                    y={row * rowHeight + 18}
                    width={x(to) - x(from)}
                    patternId={patternId}
                  />
                )
              })}
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}
