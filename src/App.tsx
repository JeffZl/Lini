import { AppShell } from '@/components/shell/AppShell'
import { HeaderClock } from '@/features/run/HeaderClock'
import { RunKeeper } from '@/features/run/useRun'

export function App() {
  return (
    <>
      <RunKeeper />
      <AppShell live={<HeaderClock />} />
    </>
  )
}
