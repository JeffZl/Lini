import { useCallback, useState, useSyncExternalStore } from 'react'

/**
 * The width that TV mode is laid out for, before it is enlarged to fill the screen. A line
 * with more machines is also taller, and this keeps both about as wide as a display.
 */
const widthFor = (machines: number) => Math.max(1120, 640 + machines * 100)

const subscribe = (listener: () => void) => {
  window.addEventListener('resize', listener)
  return () => window.removeEventListener('resize', listener)
}
const readSize = () => `${window.innerWidth}x${window.innerHeight}`

/**
 * How much bigger the content can be so that all of it still fits on the screen.
 * Null on small screens, which scroll instead.
 */
export function useFit(machines: number) {
  const designWidth = widthFor(machines)
  const [width = 0, height = 0] = useSyncExternalStore(subscribe, readSize).split('x').map(Number)
  const [content, setContent] = useState(0)
  // Enlarging does not change the measured height, so this cannot go round in circles.
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return
    const observer = new ResizeObserver(() => setContent(element.offsetHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const scale = Math.min(width / designWidth, content > 0 ? height / content : 1)
  if (width < designWidth || scale < 1) return { ref, fit: null }
  return {
    ref,
    fit: {
      width: designWidth,
      scale,
      left: (width - designWidth * scale) / 2,
      top: (height - content * scale) / 2,
    },
  }
}
