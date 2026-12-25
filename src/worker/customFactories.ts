import { prepareLine, type Line } from '@/engine/line'
import { loadFactories, removeFactory, saveFactory } from '@/storage/saves'
import { blueprintSchema, buildTemplate, type Blueprint } from '@/templates/custom'
import { findLine } from './session'

/** The factories a visitor drew. */

const mostKept = 30
/** What the browser refused to store, which lasts until the page is closed. */
const unsaved = new Map<string, Blueprint>()

/**
 * Read again each time, because another tab may have changed them. Anything that is
 * damaged or from another version is left out.
 */
async function all(): Promise<Map<string, Blueprint>> {
  const stored = await loadFactories().catch(() => [])
  const readable = stored.flatMap((value) => {
    const parsed = blueprintSchema.safeParse(value)
    return parsed.success ? [[parsed.data.id, parsed.data] as const] : []
  })
  return new Map([...readable, ...unsaved])
}

export const listCustom = async () => [...(await all()).values()]

export const findCustom = async (factoryId: string) => (await all()).get(factoryId)

/** Undefined when there is no such factory, or when it is drawn but cannot run yet. */
export function lineOf(factory: string | Blueprint | undefined): Line | undefined {
  if (typeof factory === 'string') return findLine(factory)
  const template = factory && buildTemplate(factory).template
  return template ? prepareLine(template) : undefined
}

/** Returns whether there was room for it, and whether the browser stored it. */
export async function keepCustom(blueprint: Blueprint) {
  const factories = await all()
  const before = factories.get(blueprint.id)
  if (!before && factories.size >= mostKept) return { ok: false, stored: false }
  // A new version, so a run of the older drawing is not continued.
  const version = before ? before.version + 1 : blueprint.version
  const kept = { ...blueprint, version }
  try {
    await saveFactory(kept)
    unsaved.delete(kept.id)
    return { ok: true, stored: true }
  } catch {
    unsaved.set(kept.id, kept)
    return { ok: true, stored: false }
  }
}

export async function dropCustom(factoryId: string) {
  unsaved.delete(factoryId)
  await removeFactory(factoryId).catch(() => undefined)
}
