import { createBrowserRouter, type RouteObject } from 'react-router'
import { morePath, pages } from '@/components/shell/pages'
import { PageLoading } from '@/components/states/PageLoading'
import { NotFoundPage, RouteErrorPage } from '@/components/states/RouteStates'
import { AlarmsPage } from '@/features/alarms/AlarmsPage'
import { DowntimePage } from '@/features/downtime/DowntimePage'
import { FloorPage } from '@/features/floor/FloorPage'
import { MorePage } from '@/features/more/MorePage'
import { PlaceholderPage, type UnbuiltPage } from '@/features/placeholder/PlaceholderPage'
import { OrdersPage } from '@/features/orders/OrdersPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { StartPage } from '@/features/start/StartPage'
import { App } from './App'

const built = {
  floor: <FloorPage />,
  alarms: <AlarmsPage />,
  downtime: <DowntimePage />,
  orders: <OrdersPage />,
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
          ...pages.map(({ id, path }) => ({
            path,
            element:
              id in built ? (
                built[id as keyof typeof built]
              ) : (
                <PlaceholderPage key={id} page={id as UnbuiltPage} />
              ),
          })),
          { path: morePath, element: <MorePage /> },
          ...devRoutes,
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
