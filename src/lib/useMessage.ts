import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

/** Translates a key that comes from a factory template instead of from code. */
export function useMessage() {
  const { t } = useTranslation()
  return useCallback((key: string) => t(key as 'app.name'), [t])
}
