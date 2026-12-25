import { useEffect, useState } from 'react'
import { loadReport } from '@/features/run/client'
import { useRun } from '@/features/run/useRun'
import type { Report, ReportPeriod } from '@/model/report'

/** The report of a period, renewed each simulated minute while the period is still going on. */
export function useReport(period: ReportPeriod, at: number | null) {
  const { steady, past } = useRun()
  const [answer, setAnswer] = useState<{ report: Report | null }>()
  const time = steady?.time ?? 0
  const ready = past?.share === 1
  const finished = at !== null && answer?.report?.ongoing === false
  const minute = finished ? 0 : Math.floor(time / 60)

  useEffect(() => {
    let wanted = true
    void loadReport(period, at ?? minute * 60 + 59).then((report) => {
      if (wanted) setAnswer({ report })
    })
    return () => {
      wanted = false
    }
  }, [period, at, minute, ready])

  return { report: answer?.report ?? null, ready: ready && answer !== undefined, past }
}
