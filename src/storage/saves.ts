import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { SavedPast } from './past'
import type { SavedRun } from './savedRun'

interface LiniDatabase extends DBSchema {
  /** The last run of each factory, by factory id. */
  runs: { key: string; value: SavedRun }
  /** The weeks before it, for reports, by factory id. */
  past: { key: string; value: SavedPast }
}

let database: Promise<IDBPDatabase<LiniDatabase>> | undefined

function open() {
  database ??= openDB<LiniDatabase>('lini', 2, {
    upgrade: (created, from) => {
      if (from < 1) created.createObjectStore('runs')
      created.createObjectStore('past')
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
