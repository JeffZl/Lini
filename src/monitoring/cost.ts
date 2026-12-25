import type { Rules } from './rules'

/**
 * What a stop costs: the good units the bottleneck could not make, times what one earns.
 * Only the bottleneck counts, because the other machines can catch up.
 */
export const lostUnits = (rules: Pick<Rules, 'ratedSpeed'>, bottleneckSeconds: number) =>
  bottleneckSeconds * rules.ratedSpeed

export const lostMargin = (
  rules: Pick<Rules, 'ratedSpeed' | 'products'>,
  bottleneckSeconds: number,
  productId: string | null,
) =>
  lostUnits(rules, bottleneckSeconds) *
  (rules.products.find(({ id }) => id === productId)?.margin ?? 0)
