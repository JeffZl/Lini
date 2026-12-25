import { templates } from '@/templates'
import { findChallenge } from '@/templates/challenges'
import { readSavedRun, saveVersion, type SavedRun } from '@/storage/savedRun'
import { readSavedPast } from '@/storage/past'
import { loadPast, loadRun, loadRuns, savePast, saveRun } from '@/storage/saves'
import type { Line } from '@/engine/line'
import type { ShiftTotals } from '@/model/report'
import { dayOf } from '@/monitoring/reports'
import { envelopeSchema, type Preview, type Reply, type Request, type Result } from './messages'
import {
  act,
  catchUp,
  doDeskWork,
  findLine,
  makePreview,
  newChallenge,
  newSession,
  restoreSession,
  skipIdle,
  step,
  takeHistory,
  takeLedger,
  takeReport,
  takeSnapshot,
  type Session,
} from './session'
import { claimRun, type Claim } from './claim'
import { dropCustom, findCustom, keepCustom, lineOf, listCustom } from './customFactories'
import { pastParts, pastVersion } from './past'
import type { PastJob, PastNews } from './pastWorker'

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
  if (step(session, seconds).changes.length > 0) post(takeHistory(session))
  if (Math.floor(session.run.time / 60) !== minute) post(takeLedger(session))
  postSnapshot()
  if (session.paused) {
    // The shift of a challenge is over.
    schedule()
    void save()
  } else if (now - lastSave > saveEvery) void save()
}

/* Storage */

async function save() {
  if (!session || readOnly()) return
  lastSave = performance.now()
  const { run, monitor, actions, speed, paused, role, challenge } = session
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
    challenge,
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

/* Past data for reports */

interface Past {
  factoryId: string
  today: number
  /** Undefined until it is ready. */
  shifts: ShiftTotals[] | undefined
  workers: Worker[]
}

let past: Past | undefined

/** The finished past data of this factory, or undefined after starting to make it. */
function findPast({ line, monitor }: Session): ShiftTotals[] | undefined {
  const factoryId = line.template.id
  const today = dayOf(monitor.totals.since)
  if (past?.factoryId !== factoryId || past.today !== today) {
    for (const worker of past?.workers ?? []) worker.terminate()
    past = { factoryId, today, shifts: undefined, workers: [] }
    void preparePast(past, line)
  }
  return past.shifts
}

async function preparePast(wanted: Past, line: Line) {
  const { factoryId, today } = wanted
  const finish = (shifts: ShiftTotals[], failed = false) => {
    if (past !== wanted) return
    wanted.shifts = shifts
    post({ type: 'past', share: 1, failed })
  }
  try {
    const stored = await loadPast(factoryId).catch(() => undefined)
    const known = readSavedPast(stored, line, { version: pastVersion, today })
    if (known) {
      finish(known)
      return
    }
    const factory = (await findCustom(factoryId)) ?? factoryId
    const parts = pastParts(today)
    const shares = parts.map(() => 0)
    const made = await Promise.all(
      parts.map((part, index) =>
        makePart(wanted, { factory, part }, (share) => {
          shares[index] = share
          const all = shares.reduce((sum, value) => sum + value, 0) / parts.length
          // The last bit is putting it together.
          if (past === wanted) post({ type: 'past', share: all * 0.99, failed: false })
        }),
      ),
    )
    const shifts = made.flat()
    finish(shifts)
    const { version: templateVersion } = line.template
    // Without storage it is made again next time.
    await savePast(factoryId, { version: pastVersion, templateVersion, today, shifts }).catch(
      () => undefined,
    )
  } catch (error) {
    console.error('The past data could not be made:', error)
    // Reports of the visitor's own run still work.
    finish([], true)
  }
}

const makePart = (owner: Past, job: PastJob, onShare: (share: number) => void) =>
  new Promise<ShiftTotals[]>((resolve, reject) => {
    const worker = new Worker(new URL('./pastWorker.ts', import.meta.url), { type: 'module' })
    owner.workers.push(worker)
    worker.addEventListener('message', (event: MessageEvent<PastNews>) => {
      if ('share' in event.data) {
        onShare(event.data.share)
        return
      }
      worker.terminate()
      resolve(event.data.shifts)
    })
    worker.addEventListener('error', (event) => {
      event.preventDefault()
      worker.terminate()
      reject(new Error(event.message || 'The past worker could not start.'))
    })
    worker.postMessage(job)
  })

/* Requests */

const randomSeed = () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % 1_000_000

async function openRun(request: Extract<Request, { type: 'open' }>): Promise<Result> {
  const { factoryId, mode, today, seed, seen, challengeId } = request
  const blueprint = await findCustom(factoryId)
  const line = lineOf(blueprint ?? factoryId)
  if (!line) return { ok: false, reason: blueprint ? 'unfinishedFactory' : 'unknownFactory' }

  const challenge = challengeId === undefined ? undefined : findChallenge(challengeId)
  if (challengeId !== undefined && challenge?.factoryId !== factoryId) {
    return { ok: false, reason: 'unknownChallenge' }
  }

  const alreadyRunning =
    session?.run.templateId === factoryId &&
    session.line.template.version === line.template.version &&
    !readOnly()
  if (blueprint) post({ type: 'drawing', blueprint })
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
  session = saved
    ? restoreSession(line, saved)
    : challenge
      ? newChallenge(line, challenge, today)
      : newSession(line, seed ?? randomSeed(), today)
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
  const custom = await listCustom()
  const saves = stored
    .flatMap((value) => {
      const factoryId = (value as Partial<SavedRun> | null)?.factoryId ?? ''
      const line = lineOf(custom.find((own) => own.id === factoryId) ?? factoryId)
      const saved = line && readSavedRun(value, line)
      return saved ? [saved] : []
    })
    .sort((a, b) => b.savedAt - a.savedAt)
    .map(({ factoryId, run }) => ({ factoryId, seed: run.seed, time: run.time }))
  post({ type: 'home', id, saves, previews, custom, saving })
}

async function handle(id: number, request: Request) {
  if (request.type === 'home') {
    await home(id)
    return
  }
  if (request.type === 'report') {
    const shifts = session && findPast(session)
    const report =
      session && shifts ? takeReport(session, shifts, request.period, request.at) : null
    post({ type: 'report', id, report })
    return
  }
  post({ type: 'result', id, result: await answer(request) })
}

async function answer(request: Exclude<Request, { type: 'home' | 'report' }>): Promise<Result> {
  switch (request.type) {
    case 'open':
      return openRun(request)
    case 'leave':
      await close()
      return { ok: true }
    case 'saveFactory': {
      const { ok, stored } = await keepCustom(request.blueprint)
      if (!ok) return { ok: false, reason: 'tooManyFactories' }
      return stored ? { ok: true } : { ok: false, reason: 'notStored' }
    }
    case 'deleteFactory':
      if (session?.run.templateId === request.factoryId) {
        session = undefined
        await close()
      }
      await dropCustom(request.factoryId)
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
      schedule()
      break
    case 'setRole':
      session.role = request.role
      break
    case 'desk':
      result = doDeskWork(session, request.action)
      break
    case 'command':
      result = act(session, request.command)
      if (session.paused) schedule()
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
