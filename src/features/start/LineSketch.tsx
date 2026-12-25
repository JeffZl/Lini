const box = 18
const gap = 14

/** A line that is not built yet, drawn the way an unplanned machine is: dashed. */
export function LineSketch({ steps }: { steps: number }) {
  const width = steps * box + (steps - 1) * gap
  return (
    <svg width={width + 2} height={box + 2} aria-hidden className="max-md:hidden">
      {Array.from({ length: steps }, (_, index) => {
        const x = 1 + index * (box + gap)
        return (
          <g key={index} className="stroke-muted-foreground fill-none">
            <rect x={x} y={1} width={box} height={box} rx={2} strokeDasharray="3 2.5" />
            {index > 0 && <path d={`M${x - gap} ${1 + box / 2}h${gap}`} />}
          </g>
        )
      })}
    </svg>
  )
}
