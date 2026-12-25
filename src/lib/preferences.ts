/**
 * Small saved choices, such as language and theme.
 * Storage can be blocked, so every access is allowed to fail quietly.
 */
type PreferenceKey = 'language' | 'theme'

const storageKey = (key: PreferenceKey) => `lini.${key}`

export function readPreference(key: PreferenceKey): string | null {
  try {
    return localStorage.getItem(storageKey(key))
  } catch {
    return null
  }
}

export function savePreference(key: PreferenceKey, value: string): void {
  try {
    localStorage.setItem(storageKey(key), value)
  } catch {
    // The choice still works for this visit.
  }
}
