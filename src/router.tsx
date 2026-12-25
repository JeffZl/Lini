import { createBrowserRouter, type RouteObject } from 'react-router'
import { AppShell } from '@/components/shell/AppShell'
import { morePath, pages } from '@/components/shell/pages'
import { PageLoading } from '@/components/states/PageLoading'
import { NotFoundPage, RouteErrorPage } from '@/components/states/RouteStates'
import { MorePage } from '@/features/more/MorePage'
import { PlaceholderPage } from '@/features/placeholder/PlaceholderPage'
import { StartPage } from '@/features/start/StartPage'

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
    element: <AppShell />,
    HydrateFallback: PageLoading,
    children: [
      {
        errorElement: <RouteErrorPage />,
        children: [
          { path: '/', element: <StartPage /> },
          ...pages.map(({ id, path }) => ({
            path,
            element: <PlaceholderPage key={id} page={id} />,
          })),
          { path: morePath, element: <MorePage /> },
          ...devRoutes,
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
