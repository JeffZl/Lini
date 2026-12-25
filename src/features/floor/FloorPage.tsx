import { useTranslation } from 'react-i18next'
import { RunPage } from '@/features/run/RunPage'
import { FloorView } from './FloorView'

export function FloorPage() {
  const { t } = useTranslation()
  return (
    <RunPage title={t('pages.floor.title')} ownHeading>
      {(data) => <FloorView {...data} />}
    </RunPage>
  )
}
