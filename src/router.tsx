import { createBrowserRouter, type RouteObject } from 'react-router'
import { morePath, pages } from '@/components/shell/pages'
import { PageLoading } from '@/components/states/PageLoading'
import { NotFoundPage, RouteErrorPage } from '@/components/states/RouteStates'
import { FloorPage } from '@/features/floor/FloorPage'
import { MorePage } from '@/features/more/MorePage'
import { PlaceholderPage } from '@/features/placeholder/PlaceholderPage'
import { StartPage } from '@/features/start/StartPage'
import { App } from './App'

const unbuiltPages = pages.flatMap(({ id, path }) => (id === 'floor' ? [] : [{ id, path }]))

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
          { path: '/floor', element: <FloorPage /> },
          ...unbuiltPages.map(({ id, path }) => ({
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
