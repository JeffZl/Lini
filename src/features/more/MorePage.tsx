import { ChevronRightIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { pages } from '@/components/shell/pages'
import { PageHeading } from '@/components/states/PageHeading'

/** The phone's way to the pages that do not fit in the bottom bar. */
export function MorePage() {
  const { t } = useTranslation()
  const links = [
    ...pages
      .filter((page) => !page.primary)
      .map(({ id, path }) => ({ path, label: t(`pages.${id}.title`) })),
    { path: '/challenges', label: t('pages.challenges.title') },
    { path: '/', label: t('pages.more.start') },
  ]
  return (
    <div className="flex flex-col gap-4">
      <PageHeading title={t('pages.more.title')} />
      <ul className="bg-card max-w-xl divide-y rounded-md border">
        {links.map(({ path, label }) => (
          <li key={path}>
            <Link to={path} className="flex min-h-14 items-center justify-between px-4 text-base">
              {label}
              <ChevronRightIcon className="text-muted-foreground size-5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
