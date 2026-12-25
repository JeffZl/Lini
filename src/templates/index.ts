import type { Template } from '@/engine/template'
import { drinks } from './drinks'
import { plastic } from './plastic'

/** Every factory that has been built so far. */
export const templates: readonly Template[] = [plastic, drinks]

export const findTemplate = (id: string) => templates.find((template) => template.id === id)

/** For pages, which may read a factory's data but never touch the engine. */
export type { MachineTemplate, ReadingTemplate, Template } from '@/engine/template'
