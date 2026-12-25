import type { Report, ReportPeriod } from '@/model/report'
import type { AppRefusal } from '@/model/run'
import type { Template } from '@/templates'
import { buildTemplate, type Blueprint } from '@/templates/custom'
import { rememberBest } from '@/features/challenges/best'
import { forgetSeen, readSeen, rememberSeen } from './lastSeen'
import {
  longestCatchUp,
  replySchema,
  type Envelope,
  type History,
  type Ledger,
  type Preview,
  type Request,
  type Result,
  type SaveSummary,
  type Snapshot,
} from '@/worker/messages'

/**
 * The page's side of the worker. Holds the latest news and nothing else:
 * everything shown on screen was worked out by the worker.
 */

export type RunStatus =
  /** No factory is open. */
  | { phase: 'closed'; reason?: AppRefusal }
  | { phase: 'opening' }
  | { phase: 'open' }
  | { phase: 'crashed' }

export interface RunView {
  status: RunStatus
  /** The latest news, up to four times a second. For the ribbon and buffers. */
  live: Snapshot | undefined
  /** The same, renewed at most once a second, so numbers can be read. */
  steady: Snapshot | undefined
  history: History | undefined
  /** Alarms, downtime and orders. */
  ledger: Ledger | undefined
  /** The weeks before this run, made when a report is first opened. */
  past: { share: number; failed: boolean } | undefined
  /** The factory that is open, when it comes from the builder. */
  drawn: Template | undefined
}

export interface Home {
  saves: SaveSummary[]
  previews: Record<string, Preview>
  custom: Blueprint[]
  /** False when this browser blocks storage. */
  saving: boolean
}

/** Which factory this tab has open, so a reload returns to it. */
const tabKey = 'lini.factory'

const closed: RunView = {
  status: { phase: 'closed' },
  live: undefined,
  steady: undefined,
  history: undefined,
  ledger: undefined,
  past: undefined,
  drawn: undefined,
}

let view: RunView = closed
const listeners = new Set<() => void>()

let worker: Worker | undefined
let nextId = 1
const waiting = new Map<
  number,
  {
    result?: (result: Result) => void
    home?: (home: Home) => void
    report?: (report: Report | null) => void
  }
>()
let steadySince = 0

export const getView = () => view

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function show(changes: Partial<RunView>) {
  view = { ...view, ...changes }
  for (const listener of listeners) listener()
}

function crash(message: string) {
  console.error('The simulation stopped:', message)
  worker?.terminate()
  worker = undefined
  for (const { result, report } of waiting.values()) {
    result?.({ ok: false, reason: 'noRun' })
    report?.(null)
  }
  waiting.clear()
  show({ status: { phase: 'crashed' } })
}

function receive(data: unknown) {
  const parsed = replySchema.safeParse(data)
  if (!parsed.success) {
    crash(parsed.error.message)
    return
  }
  const reply = parsed.data
  switch (reply.type) {
    case 'snapshot': {
      const now = performance.now()
      const previous = view.steady
      // A new speed, pause or run should show at once.
      const turned =
        previous?.paused !== reply.paused ||
        previous.speed !== reply.speed ||
        previous.seed !== reply.seed ||
        reply.time < previous.time
      const renew = turned || now - steadySince >= 990
      if (renew) steadySince = now
      show({ live: reply, ...(renew && { steady: reply }) })
      break
    }
    case 'history':
      show({ history: reply })
      break
    case 'ledger':
      if (reply.challenge) rememberBest(reply.challenge)
      show({ ledger: reply })
      break
    case 'report':
      waiting.get(reply.id)?.report?.(reply.report)
      waiting.delete(reply.id)
      break
    case 'past':
      show({ past: { share: reply.share, failed: reply.failed } })
      break
    case 'home':
      waiting.get(reply.id)?.home?.(reply)
      waiting.delete(reply.id)
      break
    case 'drawing':
      show({ drawn: buildTemplate(reply.blueprint).template ?? undefined })
      break
    case 'result':
      waiting.get(reply.id)?.result?.(reply.result as Result)
      waiting.delete(reply.id)
      break
    case 'crashed':
      crash(reply.message)
      break
  }
}

function connect(): Worker {
  if (worker) return worker
  const created = new Worker(new URL('../../worker/worker.ts', import.meta.url), { type: 'module' })
  created.addEventListener('message', (event: MessageEvent<unknown>) => {
    receive(event.data)
  })
  created.addEventListener('error', (event) => {
    event.preventDefault()
    crash(event.message || 'The worker could not start.')
  })
  created.addEventListener('messageerror', () => {
    crash('A message could not be read.')
  })
  worker = created
  if (document.visibilityState === 'hidden') send({ type: 'setVisible', visible: false })
  return created
}

function send(request: Request, id = nextId++) {
  connect().postMessage({ id, request } satisfies Envelope)
  return id
}

function ask(request: Exclude<Request, { type: 'home' | 'report' }>): Promise<Result> {
  return new Promise((resolve) => {
    const id = nextId++
    waiting.set(id, { result: resolve })
    send(request, id)
  })
}

/** Null while the past data is still being made: `past` in the view tells how far it is. */
export function loadReport(period: ReportPeriod, at: number): Promise<Report | null> {
  return new Promise((resolve) => {
    const id = nextId++
    waiting.set(id, { report: resolve })
    send({ type: 'report', period, at }, id)
  })
}

export function loadHome(): Promise<Home> {
  return new Promise((resolve) => {
    const id = nextId++
    waiting.set(id, {
      home: ({ saves, previews, custom, saving }) => {
        resolve({ saves: saves.map(upToSeen), previews, custom, saving })
      },
    })
    send({ type: 'home' }, id)
  })
}

/** Continuing a run replays it up to what this browser last showed, so say that time. */
function upToSeen(save: SaveSummary): SaveSummary {
  const seen = readSeen(save.factoryId)
  const missing = seen?.seed === save.seed ? seen.time - save.time : 0
  return missing > 0 && missing <= longestCatchUp ? { ...save, time: save.time + missing } : save
}

/** Midnight today where the visitor is, written as if it were UTC. */
function today() {
  const now = new Date()
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 1000
}

function rememberTab(factoryId: string | undefined) {
  try {
    if (factoryId) sessionStorage.setItem(tabKey, factoryId)
    else sessionStorage.removeItem(tabKey)
  } catch {
    // A reload will then lead to the start page.
  }
}

export function factoryOfTab(): string | undefined {
  try {
    return sessionStorage.getItem(tabKey) ?? undefined
  } catch {
    return undefined
  }
}

export async function openRun(
  factoryId: string,
  mode: 'continue' | 'new',
  /** For a new run: a certain seed, or a challenge, which brings its own. */
  { seed, challengeId }: { seed?: number | undefined; challengeId?: string } = {},
): Promise<Result> {
  const switching = view.live?.factoryId !== factoryId
  show({
    status: { phase: 'opening' },
    ...(switching && {
      live: undefined,
      steady: undefined,
      history: undefined,
      ledger: undefined,
      past: undefined,
    }),
  })
  rememberTab(factoryId)
  if (mode === 'new') forgetSeen(factoryId)
  const seen = readSeen(factoryId)
  const result = await ask({
    type: 'open',
    factoryId,
    mode,
    today: today(),
    ...(seed !== undefined && { seed }),
    ...(challengeId !== undefined && { challengeId }),
    ...(seen && { seen }),
  })
  // A crash has its own message, which must stay.
  if (getView().status.phase !== 'opening') return result
  if (result.ok) {
    show({ status: { phase: 'open' } })
  } else {
    rememberTab(undefined)
    show({ ...closed, status: { phase: 'closed', reason: result.reason } })
  }
  return result
}

/** A factory from the builder, which may still have problems. */
export const saveFactory = (blueprint: Blueprint) => ask({ type: 'saveFactory', blueprint })

export const deleteFactory = (factoryId: string) => ask({ type: 'deleteFactory', factoryId })

/** Saves and closes the run, when the visitor goes back to choose a factory. */
export function leaveRun() {
  if (view.status.phase === 'closed') return
  if (view.live && !view.live.readOnly) rememberSeen(view.live)
  if (worker) void ask({ type: 'leave' })
  show(closed)
}

export const act = (
  request: Extract<
    Request,
    { type: 'command' | 'skipIdle' | 'setSpeed' | 'setPaused' | 'desk' | 'setRole' }
  >,
) => ask(request)

/** A hidden page pauses the run. Browsers slow hidden pages down anyway. */
export function watchVisibility() {
  const tell = () => {
    const { live } = view
    if (document.visibilityState === 'hidden' && live && !live.readOnly) rememberSeen(live)
    if (worker) send({ type: 'setVisible', visible: document.visibilityState === 'visible' })
  }
  document.addEventListener('visibilitychange', tell)
  window.addEventListener('pagehide', tell)
}
