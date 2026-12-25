import type { Template } from '@/engine/template'
import { plastic } from './plastic'

/** Every factory that has been built so far. */
export const templates: readonly Template[] = [plastic]

export const findTemplate = (id: string) => templates.find((template) => template.id === id)
