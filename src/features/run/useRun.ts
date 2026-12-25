import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import type { AppRefusal } from '@/model/run'
import { act, factoryOfTab, getView, openRun, subscribe, watchVisibility } from './client'

export const useRun = () => useSyncExternalStore(subscribe, getView)

/** Pages where no factory is running. */
const isOutside = (path: string) =>
  ['/', '/shared', '/challenges'].includes(path) || path.startsWith('/builder')

/** Reopens this tab's factory after a reload, and pauses it while the page is hidden. */
export function RunKeeper() {
  const { pathname } = useLocation()
  useEffect(watchVisibility, [])
  useEffect(() => {
    const factoryId = factoryOfTab()
    if (!isOutside(pathname) && factoryId && getView().status.phase === 'closed') {
      void openRun(factoryId, 'continue')
    }
  }, [pathname])
  return null
}

/** Sends something to the worker and keeps the reason if it is refused. */
export function useAct() {
  const { t } = useTranslation()
  const [refusal, setRefusal] = useState<AppRefusal>()
  const send = async (request: Parameters<typeof act>[0]) => {
    const result = await act(request)
    setRefusal(result.ok ? undefined : result.reason)
    return result.ok
  }
  return { send, problem: refusal && t(`refusal.${refusal}`) }
}
