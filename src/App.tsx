import { useTranslation } from 'react-i18next'
import { AppShell } from '@/components/shell/AppShell'
import { HeaderClock } from '@/features/run/HeaderClock'
import { RoleMenu } from '@/features/run/RoleMenu'
import { RunKeeper, useRun } from '@/features/run/useRun'

export function App() {
  const { t } = useTranslation()
  const { ledger } = useRun()
  const unseen = ledger?.alarms.filter(({ state }) => state === 'active') ?? []
  return (
    <>
      <RunKeeper />
      <AppShell
        live={
          <>
            <HeaderClock />
            <RoleMenu />
          </>
        }
        badges={
          unseen.length > 0
            ? {
                alarms: {
                  value: unseen.length,
                  critical: unseen.some(({ level }) => level === 'critical'),
                  label: t('alarm.unseen'),
                },
              }
            : {}
        }
      />
    </>
  )
}
