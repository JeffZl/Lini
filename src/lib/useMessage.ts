import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Translates a key that comes from a factory template instead of from code. A name that
 * a visitor typed in the builder starts with "=" and is shown exactly as it is.
 */
export function useMessage() {
  const { t } = useTranslation()
  return useCallback(
    (key: string) => (key.startsWith('=') ? key.slice(1) : t(key as 'app.name')),
    [t],
  )
}
