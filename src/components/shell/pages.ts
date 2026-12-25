import {
  BellIcon,
  ChartColumnIcon,
  ClipboardListIcon,
  FactoryIcon,
  ScanSearchIcon,
  TimerOffIcon,
  WrenchIcon,
  type LucideIcon,
} from 'lucide-react'

export type PageId =
  'floor' | 'alarms' | 'downtime' | 'orders' | 'quality' | 'maintenance' | 'reports'

export interface PageLink {
  id: PageId
  path: string
  icon: LucideIcon
  /** Shown in the phone's bottom bar. The others are under "More". */
  primary: boolean
}

export const pages: readonly PageLink[] = [
  { id: 'floor', path: '/floor', icon: FactoryIcon, primary: true },
  { id: 'alarms', path: '/alarms', icon: BellIcon, primary: true },
  { id: 'downtime', path: '/downtime', icon: TimerOffIcon, primary: false },
  { id: 'orders', path: '/orders', icon: ClipboardListIcon, primary: true },
  { id: 'quality', path: '/quality', icon: ScanSearchIcon, primary: false },
  { id: 'maintenance', path: '/maintenance', icon: WrenchIcon, primary: false },
  { id: 'reports', path: '/reports', icon: ChartColumnIcon, primary: true },
]

export const morePath = '/more'
