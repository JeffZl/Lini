import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { MachineState } from '@/model/state'
import { useElementWidth } from '@/lib/useElementWidth'
import { BufferLevel } from './BufferLevel'
import { layoutLine } from './layout'
import { MachineNode } from './MachineNode'
import { StatePatterns } from './StatePatterns'

/** Names, rates and readings arrive already translated and formatted. */
export interface FloorMachine {
  id: string
  name: string
  state: MachineState
  rate: string
  reading?: { label: string; value: string }
}

export interface FloorBuffer {
  id: string
  name: string
  unit: string
  level: number
  capacity: number
}

interface FloorMapProps {
  /** In line order. */
  machines: readonly FloorMachine[]
  /** buffers[i] sits between machines[i] and machines[i + 1]. */
  buffers: readonly FloorBuffer[]
  selectedId?: string | undefined
  onSelect?: (id: string) => void
  /** Stops all movement and fades the values, so old numbers never look live. */
  paused?: boolean
}

/** Below this width the line is drawn top to bottom. */
const verticalBelow = 560

export function FloorMap({
  machines,
  buffers,
  selectedId,
  onSelect,
  paused = false,
}: FloorMapProps) {
  const { t } = useTranslation()
  const patternId = useId()
  const [ref, width] = useElementWidth()
  const layout = layoutLine(
    machines.length,
    width,
    width < verticalBelow ? 'vertical' : 'horizontal',
  )

  return (
    <div ref={ref} className="overflow-x-auto" style={{ minHeight: layout.height }}>
      {width > 0 && (
        <svg
          role="group"
          aria-label={t('floorMap.label')}
          width={layout.width}
          height={layout.height}
          className="block"
        >
          <StatePatterns id={patternId} />
          {layout.gaps.map((gap, index) => {
            const buffer = buffers[index]
            if (!buffer) return null
            return (
              <BufferLevel
                key={buffer.id}
                buffer={buffer}
                gap={gap}
                direction={layout.direction}
                filling={!paused && machines[index]?.state === 'running'}
                emptying={!paused && machines[index + 1]?.state === 'running'}
                faded={paused}
              />
            )
          })}
          {layout.nodes.map((box, index) => {
            const machine = machines[index]
            if (!machine) return null
            return (
              <MachineNode
                key={machine.id}
                machine={machine}
                box={box}
                direction={layout.direction}
                patternId={patternId}
                selected={machine.id === selectedId}
                faded={paused}
                onSelect={onSelect}
              />
            )
          })}
        </svg>
      )}
    </div>
  )
}
