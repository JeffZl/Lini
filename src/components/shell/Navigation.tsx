import { EllipsisIcon, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation } from 'react-router'
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'
import { morePath, pages, type PageId } from './pages'

export interface PageBadge {
  value: number
  critical: boolean
  /** For screen readers, such as "2 active alarms". */
  label: string
}
export type PageBadges = Partial<Record<PageId, PageBadge>>

/** How many things on a page need attention. */
function Badge({ badge }: { badge: PageBadge | undefined }) {
  if (!badge) return null
  return (
    <b
      className={cn(
        'absolute top-1 left-[calc(50%+0.25rem)] grid h-5 min-w-5 place-items-center rounded-sm px-1 font-mono text-xs font-medium lg:static lg:ml-auto',
        badge.critical ? 'bg-down text-on-down' : 'bg-waiting text-on-waiting',
      )}
    >
      <span aria-hidden>{badge.value}</span>
      <span className="sr-only">{` ${badge.label}`}</span>
    </b>
  )
}

export function SideNav({ badges }: { badges: PageBadges }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  return (
    <SidebarProvider className="hidden min-h-0 w-auto md:block">
      <nav aria-label={t('nav.label')} className="sticky top-0 h-svh">
        <Sidebar collapsible="none" className="w-24 border-r lg:w-56">
          <SidebarHeader className="h-14 justify-center border-b p-0 lg:px-3">
            <Link
              to="/"
              className="flex min-h-11 items-center justify-center text-lg font-semibold lg:justify-start lg:px-3"
            >
              {t('app.name')}
            </Link>
          </SidebarHeader>
          <SidebarContent>
            <SidebarMenu className="gap-1 p-2 lg:p-3">
              {pages.map(({ id, path, icon: Icon }) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton
                    asChild
                    isActive={pathname === path}
                    className="h-auto min-h-16 flex-col justify-center gap-1 px-1 text-center text-xs lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-left lg:text-sm [&_svg]:size-5 [&>span]:whitespace-normal relative"
                  >
                    <NavLink to={path}>
                      <Icon aria-hidden />
                      <span>{t(`pages.${id}.title`)}</span>
                      <Badge badge={badges[id]} />
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarContent>
        </Sidebar>
      </nav>
    </SidebarProvider>
  )
}

export function BottomNav({ badges }: { badges: PageBadges }) {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const underMore = pages.some((page) => !page.primary && page.path === pathname)
  return (
    <nav
      aria-label={t('nav.label')}
      className="bg-card fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-5">
        {pages
          .filter((page) => page.primary)
          .map(({ id, path, icon }) => (
            <BottomLink
              key={id}
              to={path}
              icon={icon}
              label={t(`pages.${id}.title`)}
              badge={badges[id]}
            />
          ))}
        <BottomLink
          to={morePath}
          icon={EllipsisIcon}
          label={t('pages.more.title')}
          alsoActive={underMore}
        />
      </ul>
    </nav>
  )
}

function BottomLink(props: {
  to: string
  icon: LucideIcon
  label: string
  alsoActive?: boolean
  badge?: PageBadge | undefined
}) {
  const Icon = props.icon
  return (
    <li>
      <NavLink
        to={props.to}
        className={({ isActive }) =>
          cn(
            'text-muted-foreground relative flex h-16 flex-col items-center justify-center gap-1 border-t-2 border-transparent text-xs -outline-offset-2',
            (isActive || props.alsoActive) && 'border-foreground text-foreground font-semibold',
          )
        }
      >
        <Icon className="size-5" aria-hidden />
        <span>{props.label}</span>
        <Badge badge={props.badge} />
      </NavLink>
    </li>
  )
}
