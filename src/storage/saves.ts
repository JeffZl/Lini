import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { SavedRun } from './savedRun'

interface LiniDatabase extends DBSchema {
  /** The last run of each factory, by factory id. */
  runs: { key: string; value: SavedRun }
}

let database: Promise<IDBPDatabase<LiniDatabase>> | undefined

function open() {
  database ??= openDB<LiniDatabase>('lini', 1, {
    upgrade: (created) => {
      created.createObjectStore('runs')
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
