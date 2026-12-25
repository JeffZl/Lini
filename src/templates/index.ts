import type { Template } from '@/engine/template'
import { drinks } from './drinks'
import { electronics } from './electronics'
import { food } from './food'
import { furniture } from './furniture'
import { garment } from './garment'
import { plastic } from './plastic'

/** The six factories, in the order of the start page. */
export const templates: readonly Template[] = [
  plastic,
  drinks,
  food,
  garment,
  furniture,
  electronics,
]

export const findTemplate = (id: string) => templates.find((template) => template.id === id)

export { outputOf, suppliersOf } from '@/engine/template'

/** For pages, which may read a factory's data but never touch the engine. */
export type { MachineTemplate, ReadingTemplate, Template } from '@/engine/template'
