import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Outlet, ScrollRestoration } from 'react-router'
import { BottomNav, SideNav, type PageBadges } from './Navigation'
import { HeaderMenus } from './HeaderMenus'

interface AppShellProps {
  /** Sits in the header, next to the settings. */
  live?: ReactNode
  badges?: PageBadges
}

export function AppShell({ live, badges = {} }: AppShellProps) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-svh">
      <a
        href="#content"
        className="bg-primary text-primary-foreground fixed top-2 left-2 z-50 -translate-y-20 rounded-md px-4 py-3 focus:translate-y-0"
      >
        {t('nav.skip')}
      </a>
      <SideNav badges={badges} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-card sticky top-0 z-20 flex h-14 items-center gap-1 border-b px-4 md:gap-3 lg:px-6">
          <Link
            to="/"
            className="flex min-h-11 min-w-11 items-center text-lg font-semibold md:hidden"
          >
            {t('app.name')}
          </Link>
          <p className="text-muted-foreground min-w-0 flex-1 text-xs max-md:pl-1 md:text-sm">
            <span className="md:hidden">{t('app.simulation')}</span>
            <span className="hidden md:inline">{t('app.simulated')}</span>
          </p>
          {live}
          <HeaderMenus />
        </header>
        <main id="content" tabIndex={-1} className="flex-1 p-4 pb-24 outline-none md:pb-8 lg:p-6">
          <Outlet />
        </main>
      </div>
      <BottomNav badges={badges} />
      <ScrollRestoration />
    </div>
  )
}
