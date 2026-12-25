import { templates } from '@/templates'
import { readSavedRun, saveVersion, type SavedRun } from '@/storage/savedRun'
import { loadRun, loadRuns, saveRun } from '@/storage/saves'
import type { Line } from '@/engine/line'
import { envelopeSchema, type Preview, type Reply, type Request, type Result } from './messages'
import {
  act,
  catchUp,
  doDeskWork,
  findLine,
  makePreview,
  newSession,
  restoreSession,
  skipIdle,
  step,
  takeHistory,
  takeLedger,
  takeSnapshot,
  type Session,
} from './session'
import { claimRun, type Claim } from './claim'

/**
 * Runs the factory away from the page, so the screen stays smooth.
 * This file only deals with clocks, tabs and storage. The factory is in session.ts.
 */

const saveEvery = 10_000
const refreshEvery = 3_000
/** The most real time one tick may cover, so a stalled browser never causes a jump. */
const longestTick = 2

let session: Session | undefined
let claim: Claim | undefined
let visible = true
let saving = true
let timer: ReturnType<typeof setInterval> | undefined
let lastTick = 0
let lastSave = 0
/** Simulated time that has passed but is less than a whole second. */
let owed = 0

const post = (reply: Reply) => {
  self.postMessage(reply)
}

const readOnly = () => claim !== undefined && !claim.owned

function postSnapshot() {
  if (!session) return
  post(
    takeSnapshot(session, {
      readOnly: readOnly(),
      canContinue: claim?.available ?? false,
      saving,
    }),
  )
}

function postAll() {
  if (!session) return
  post(takeHistory(session))
  post(takeLedger(session))
  postSnapshot()
}

/* Time */

function schedule() {
  clearInterval(timer)
  timer = undefined
  if (!session || !visible) return
  if (readOnly()) {
    timer = setInterval(() => enqueue(refresh), refreshEvery)
    return
  }
  if (session.paused) return
  lastTick = performance.now()
  timer = setInterval(() => guard(tick), session.speed === 1 ? 1000 : 250)
}

function tick() {
  if (!session) return
  const now = performance.now()
  owed += Math.min((now - lastTick) / 1000, longestTick) * session.speed
  lastTick = now
  const seconds = Math.max(0, Math.floor(owed))
  owed -= seconds
  const minute = Math.floor(session.run.time / 60)
  if (step(session, seconds)) post(takeHistory(session))
  if (Math.floor(session.run.time / 60) !== minute) post(takeLedger(session))
  postSnapshot()
  if (now - lastSave > saveEvery) void save()
}

/* Storage */

async function save() {
  if (!session || readOnly()) return
  lastSave = performance.now()
  const { run, monitor, actions, speed, paused, role } = session
  // A copy, because the run goes on while the browser is still writing.
  const saved: SavedRun = structuredClone({
    version: saveVersion,
    factoryId: run.templateId,
    savedAt: Date.now(),
    run,
    monitor,
    actions,
    speed,
    paused,
    role,
  })
  const before = saving
  try {
    await saveRun(saved)
    saving = true
  } catch {
    saving = false
  }
  if (saving !== before) postSnapshot()
}

async function load(factoryId: string, line: Line): Promise<SavedRun | undefined> {
  try {
    return readSavedRun(await loadRun(factoryId), line)
  } catch {
    saving = false
    return undefined
  }
}

/** In a second tab: show what the first tab last saved. */
async function refresh() {
  if (!session || !readOnly()) return
  const saved = await load(session.run.templateId, session.line)
  if (saved) session = restoreSession(session.line, saved)
  postAll()
}

/* Requests */

const randomSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 1_000_000

async function openRun(request: Extract<Request, { type: 'open' }>): Promise<Result> {
  const { factoryId, mode, today, seed, seen } = request
  const line = findLine(factoryId)
  if (!line) return { ok: false, reason: 'unknownFactory' }

  const alreadyRunning = session?.run.templateId === factoryId && !readOnly()
  if (mode === 'continue' && alreadyRunning) {
    // The run in memory is newer than its save.
    postAll()
    return { ok: true }
  }

  if (claim?.factoryId !== factoryId) {
    await close()
    claim = await claimRun(factoryId, () => {
      postSnapshot()
    })
  } else if (claim.available) {
    claim.take()
  }

  const saved = mode === 'continue' || readOnly() ? await load(factoryId, line) : undefined
  if (readOnly() && !saved) {
    await close()
    return { ok: false, reason: 'openElsewhere' }
  }
  session = saved ? restoreSession(line, saved) : newSession(line, seed ?? randomSeed(), today)
  if (saved && seen && !readOnly()) catchUp(session, seen)
  owed = 0
  // The first second shows the machines at work instead of waiting to begin.
  if (!saved) step(session, 1)
  await save()
  postAll()
  schedule()
  return { ok: true }
}

async function close() {
  clearInterval(timer)
  await save()
  claim?.release()
  claim = undefined
  session = undefined
}

let previews: Record<string, Preview> | undefined

async function home(id: number) {
  previews ??= Object.fromEntries(
    templates.flatMap((template) => {
      const line = findLine(template.id)
      return line ? [[template.id, makePreview(line)]] : []
    }),
  )
  let stored: unknown[] = []
  try {
    stored = await loadRuns()
  } catch {
    saving = false
  }
  const saves = stored
    .flatMap((value) => {
      const factoryId = (value as Partial<SavedRun> | null)?.factoryId ?? ''
      const line = findLine(factoryId)
      const saved = line && readSavedRun(value, line)
      return saved ? [saved] : []
    })
    .sort((a, b) => b.savedAt - a.savedAt)
    .map(({ factoryId, run }) => ({ factoryId, seed: run.seed, time: run.time }))
  post({ type: 'home', id, saves, previews })
}

async function handle(id: number, request: Request) {
  if (request.type === 'home') {
    await home(id)
    return
  }
  post({ type: 'result', id, result: await answer(request) })
}

async function answer(request: Exclude<Request, { type: 'home' }>): Promise<Result> {
  switch (request.type) {
    case 'open':
      return openRun(request)
    case 'leave':
      await close()
      return { ok: true }
    case 'setVisible':
      visible = request.visible
      schedule()
      if (!visible) await save()
      return { ok: true }
  }

  if (!session) return { ok: false, reason: 'noRun' }
  if (readOnly()) return { ok: false, reason: 'readOnly' }
  let result: Result = { ok: true }
  switch (request.type) {
    case 'setSpeed':
      session.speed = request.speed
      schedule()
      break
    case 'setPaused':
      session.paused = request.paused
      schedule()
      break
    case 'skipIdle':
      if (session.paused) return { ok: false, reason: 'paused' }
      skipIdle(session)
      break
    case 'setRole':
      session.role = request.role
      break
    case 'desk':
      result = doDeskWork(session, request.action)
      break
    case 'command':
      result = act(session, request.command)
      break
  }
  if (result.ok) {
    postAll()
    void save()
  }
  return result
}

/* Safety */

function crash(error: unknown) {
  clearInterval(timer)
  session = undefined
  claim?.release()
  claim = undefined
  post({ type: 'crashed', message: error instanceof Error ? error.message : String(error) })
}

function guard(work: () => void) {
  try {
    work()
  } catch (error) {
    crash(error)
  }
}

/** One thing at a time, so opening and closing never overlap. */
let queue = Promise.resolve()

function enqueue(work: () => Promise<void>) {
  queue = queue.then(work).catch(crash)
}

self.addEventListener('message', (event: MessageEvent<unknown>) => {
  guard(() => {
    const { id, request } = envelopeSchema.parse(event.data)
    enqueue(() => handle(id, request))
  })
})
