import { useSyncExternalStore } from 'react'

export type Screen = 'phone' | 'tablet' | 'desktop'

const tablet = '(min-width: 768px)'
const desktop = '(min-width: 1024px)'

function read(): Screen {
  if (matchMedia(desktop).matches) return 'desktop'
  return matchMedia(tablet).matches ? 'tablet' : 'phone'
}

function subscribe(listener: () => void) {
  const queries = [matchMedia(tablet), matchMedia(desktop)]
  for (const query of queries) query.addEventListener('change', listener)
  return () => {
    for (const query of queries) query.removeEventListener('change', listener)
  }
}

/** For the few layouts that CSS alone cannot switch, such as a panel that becomes a sheet. */
export const useScreen = () => useSyncExternalStore(subscribe, read)
