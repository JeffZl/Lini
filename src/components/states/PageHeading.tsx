import { useTranslation } from 'react-i18next'

/** The page's one h1, which also names the browser tab. */
export function PageHeading({ title }: { title: string }) {
  const { t } = useTranslation()
  const name = t('app.name')
  return (
    <>
      <title>{title === name ? name : `${title} | ${name}`}</title>
      <h1 className="text-xl font-semibold">{title}</h1>
    </>
  )
}
