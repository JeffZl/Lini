import { useSyncExternalStore } from 'react'

type Measure = (text: string) => number

/**
 * SVG text does not wrap by itself. Breaks at spaces, or between characters
 * in Chinese, and ends with "…" when it does not fit in the given lines.
 */
export function wrapText(text: string, maxWidth: number, maxLines: number, measure: Measure) {
  const pieces =
    text.match(/[\u3400-\u9fff\uff00-\uffef]|[^\s\u3400-\u9fff\uff00-\uffef]+|\s+/g) ?? []
  const lines: string[] = []
  let line = ''
  for (const piece of pieces) {
    if (line && measure((line + piece).trimEnd()) > maxWidth) {
      lines.push(line.trimEnd())
      line = piece.trimStart()
    } else {
      line += line ? piece : piece.trimStart()
    }
  }
  if (line.trimEnd()) lines.push(line.trimEnd())

  const kept = lines.slice(0, maxLines)
  return kept.map((content, index) => {
    const cutOff = index === maxLines - 1 && lines.length > maxLines
    if (!cutOff && measure(content) <= maxWidth) return content
    let short = content
    while (short && measure(`${short}…`) > maxWidth) short = short.slice(0, -1)
    return `${short.trimEnd()}…`
  })
}

let context: CanvasRenderingContext2D | null | undefined

export function measureWith(font: string): Measure {
  context ??= document.createElement('canvas').getContext('2d')
  const canvas = context
  if (!canvas) return (text) => text.length * 8
  return (text) => {
    canvas.font = font
    return canvas.measureText(text).width
  }
}

let fontLoads = 0

function subscribeToFonts(listener: () => void) {
  const onLoad = () => {
    fontLoads += 1
    listener()
  }
  document.fonts.addEventListener('loadingdone', onLoad)
  return () => document.fonts.removeEventListener('loadingdone', onLoad)
}

/** Redraws the component when a font arrives, because text widths change. */
export function useFontLoads() {
  return useSyncExternalStore(subscribeToFonts, () => fontLoads)
}
