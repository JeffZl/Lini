import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Blueprint } from '@/templates/custom'
import type { SavedPast } from './past'
import type { SavedRun } from './savedRun'

interface LiniDatabase extends DBSchema {
  /** The last run of each factory, by factory id. */
  runs: { key: string; value: SavedRun }
  /** The weeks before it, for reports, by factory id. */
  past: { key: string; value: SavedPast }
  /** Factories that the visitor drew, by factory id. */
  factories: { key: string; value: Blueprint }
}

let database: Promise<IDBPDatabase<LiniDatabase>> | undefined

function open() {
  database ??= openDB<LiniDatabase>('lini', 3, {
    upgrade: (created, from) => {
      if (from < 1) created.createObjectStore('runs')
      if (from < 2) created.createObjectStore('past')
      created.createObjectStore('factories')
    },
    // A newer version of the app in another tab needs a newer database.
    blocking: (_current, _wanted, event) => {
      ;(event.target as IDBDatabase).close()
      database = undefined
    },
    terminated: () => {
      database = undefined
    },
  })
  database.catch(() => {
    database = undefined
  })
  return database
}

/** These throw when the browser blocks storage or it is full. The caller decides what then. */

export const loadRun = async (factoryId: string): Promise<unknown> =>
  (await open()).get('runs', factoryId)

export const loadRuns = async (): Promise<unknown[]> => (await open()).getAll('runs')

export const saveRun = async (saved: SavedRun): Promise<void> => {
  await (await open()).put('runs', saved, saved.factoryId)
}

export const loadPast = async (factoryId: string): Promise<unknown> =>
  (await open()).get('past', factoryId)

export const savePast = async (factoryId: string, past: SavedPast): Promise<void> => {
  await (await open()).put('past', past, factoryId)
}

export const loadFactories = async (): Promise<unknown[]> => (await open()).getAll('factories')

export const saveFactory = async (blueprint: Blueprint): Promise<void> => {
  await (await open()).put('factories', blueprint, blueprint.id)
}

/** Its run and past data go with it. */
export const removeFactory = async (factoryId: string): Promise<void> => {
  const change = (await open()).transaction(['factories', 'runs', 'past'], 'readwrite')
  await Promise.all([
    change.objectStore('factories').delete(factoryId),
    change.objectStore('runs').delete(factoryId),
    change.objectStore('past').delete(factoryId),
    change.done,
  ])
}
