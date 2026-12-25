import { useTranslation } from 'react-i18next'
import { useFormat } from '@/lib/useFormat'
import { useMessage } from '@/lib/useMessage'
import type { Challenge, ChallengeStatus } from '@/model/challenge'
import { findTemplate, outputOf } from '@/templates'

/** A challenge in words. */
export function useChallengeText({ id, factoryId, goal }: Challenge) {
  const { t } = useTranslation()
  const message = useMessage()
  const format = useFormat()
  const template = findTemplate(factoryId)
  const unit = message(
    (template && outputOf(template, template.machines.length - 1)?.unit) ?? 'app.name',
  )
  const finished = (units: number) => `${format.number(units)} ${unit}`

  const goalText = () => {
    switch (goal.kind) {
      case 'order': {
        const product = template?.products.find(({ id }) => id === goal.productId)
        return t('challenge.goal.order', {
          amount: finished(goal.quantity),
          product: message(product?.name ?? 'order.noProduct'),
        })
      }
      case 'output':
        return t('challenge.goal.output', { amount: finished(goal.least) })
      case 'oee':
        return t('challenge.goal.oee', { share: format.percent(goal.least) })
      case 'cost':
        return t('challenge.goal.cost', { amount: format.rupiah(goal.most) })
    }
  }
  const progress = ({ delivered, output, oee, cost }: ChallengeStatus) => {
    switch (goal.kind) {
      case 'order':
        return t('challenge.now.order', {
          made: format.number(delivered),
          amount: finished(goal.quantity),
        })
      case 'output':
        return t('challenge.now.output', {
          made: format.number(output),
          amount: finished(goal.least),
        })
      case 'oee':
        return t('challenge.now.oee', {
          share: format.share(oee),
          goal: format.percent(goal.least),
        })
      case 'cost':
        return t('challenge.now.cost', {
          cost: format.rupiah(cost),
          most: format.rupiah(goal.most),
        })
    }
  }
  return {
    name: message(`challenge.list.${id}.name`),
    about: message(`challenge.list.${id}.about`),
    factory: message(template?.name ?? 'app.name'),
    goal: goalText(),
    progress,
    finished,
  }
}
