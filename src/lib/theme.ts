import { useSyncExternalStore } from 'react'
import { readPreference, savePreference } from './preferences'

export const themes = ['system', 'light', 'dark'] as const
export type Theme = (typeof themes)[number]

const darkQuery = '(prefers-color-scheme: dark)'
const listeners = new Set<() => void>()

function readTheme(): Theme {
  const saved = readPreference('theme')
  return themes.find((theme) => theme === saved) ?? 'system'
}

let current: Theme = 'system'

function apply() {
  const dark = current === 'dark' || (current === 'system' && matchMedia(darkQuery).matches)
  document.documentElement.classList.toggle('dark', dark)
}

/** Call once at start. index.html already set the class for the first paint. */
export function startTheme() {
  current = readTheme()
  apply()
  matchMedia(darkQuery).addEventListener('change', apply)
}

export function setTheme(theme: Theme) {
  current = theme
  savePreference('theme', theme)
  apply()
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => current)
}
