import type { ReactNode } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router'
import { morePath, pages, type PageId } from '@/components/shell/pages'
import { PageLoading } from '@/components/states/PageLoading'
import { NotFoundPage, RouteErrorPage } from '@/components/states/RouteStates'
import { AlarmsPage } from '@/features/alarms/AlarmsPage'
import { DowntimePage } from '@/features/downtime/DowntimePage'
import { FloorPage } from '@/features/floor/FloorPage'
import { MaintenancePage } from '@/features/maintenance/MaintenancePage'
import { MorePage } from '@/features/more/MorePage'
import { OrdersPage } from '@/features/orders/OrdersPage'
import { QualityPage } from '@/features/quality/QualityPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { StartPage } from '@/features/start/StartPage'
import { App } from './App'

const elements: Record<PageId, ReactNode> = {
  floor: <FloorPage />,
  alarms: <AlarmsPage />,
  downtime: <DowntimePage />,
  orders: <OrdersPage />,
  quality: <QualityPage />,
  maintenance: <MaintenancePage />,
  reports: <ReportsPage />,
}

const devRoutes: RouteObject[] = __SHOW_DEV_PAGES__
  ? [
      {
        path: '/dev/ui',
        lazy: async () => ({ Component: (await import('@/features/dev/DevUiPage')).DevUiPage }),
      },
    ]
  : []

export const router = createBrowserRouter([
  {
    element: <App />,
    HydrateFallback: PageLoading,
    children: [
      {
        errorElement: <RouteErrorPage />,
        children: [
          { path: '/', element: <StartPage /> },
          ...pages.map(({ id, path }) => ({ path, element: elements[id] })),
          { path: morePath, element: <MorePage /> },
          {
            path: '/tv',
            lazy: async () => ({ Component: (await import('@/features/tv/TvPage')).TvPage }),
          },
          {
            path: '/challenges',
            lazy: async () => ({
              Component: (await import('@/features/challenges/ChallengesPage')).ChallengesPage,
            }),
          },
          {
            path: '/builder',
            lazy: async () => ({
              Component: (await import('@/features/builder/BuilderPage')).BuilderPage,
            }),
          },
          {
            path: '/builder/:id',
            lazy: async () => ({
              Component: (await import('@/features/builder/EditorPage')).EditorPage,
            }),
          },
          {
            path: '/shared',
            lazy: async () => ({
              Component: (await import('@/features/builder/SharedPage')).SharedPage,
            }),
          },
          ...devRoutes,
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
