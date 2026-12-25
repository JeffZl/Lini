/** Makes sure only one tab runs a saved factory at a time. */
export interface Claim {
  factoryId: string
  /** This tab runs the factory. Otherwise it may only look. */
  owned: boolean
  /** The other tab is gone, so this one may take over. */
  available: boolean
  take: () => void
  release: () => void
}

/** Long enough for a reloaded page to let go of its own claim. */
const patience = 700

export async function claimRun(factoryId: string, onAvailable: () => void): Promise<Claim> {
  const ended = new AbortController()
  let letGo: () => void = () => undefined
  const held = new Promise<void>((resolve) => {
    letGo = resolve
  })
  const claim: Claim = {
    factoryId,
    owned: true,
    available: false,
    take: () => {
      claim.owned = true
      claim.available = false
    },
    release: () => {
      ended.abort()
      letGo()
    },
  }
  // Old browsers and pages without HTTPS have no locks. Then every tab is its own.
  const locks = (navigator as Partial<Navigator>).locks
  if (!locks) return claim

  await new Promise<void>((resolve) => {
    let waited = false
    const giveUp = setTimeout(() => {
      waited = true
      claim.owned = false
      resolve()
    }, patience)
    locks
      .request(`lini-run-${factoryId}`, { signal: ended.signal }, () => {
        clearTimeout(giveUp)
        if (waited) {
          claim.available = true
          onAvailable()
        }
        resolve()
        return held
      })
      .catch(() => {
        // Released while still waiting.
        clearTimeout(giveUp)
        resolve()
      })
  })
  return claim
}
