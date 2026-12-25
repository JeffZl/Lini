import { blueprintSchema, limits, type Blueprint } from '@/templates/custom'

/**
 * A factory as a link or a file. Both can come from anybody, so nothing in them is used
 * before its size, shape and every number has been checked.
 */

export type ReadProblem = 'notFactory' | 'tooLarge' | 'outOfRange'
export type Read = { blueprint: Blueprint } | { problem: ReadProblem }

/** Longer links are cut off by some chat apps. */
export const longestLink = 6000

const letters = 'abcdefghijklmnopqrstuvwxyz0123456789'

export const newId = () =>
  `custom${[...crypto.getRandomValues(new Uint8Array(8))]
    .map((value) => letters.charAt(value % letters.length))
    .join('')}`

/** What was opened becomes a factory of its own, and never replaces one that is here. */
const asNew = (blueprint: Blueprint): Blueprint => ({ ...blueprint, id: newId(), version: 1 })

export function readText(text: string): Read {
  if (text.length > limits.size) return { problem: 'tooLarge' }
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return { problem: 'notFactory' }
  }
  const looksRight =
    typeof value === 'object' && value !== null && 'format' in value && 'machines' in value
  if (!looksRight) return { problem: 'notFactory' }
  const parsed = blueprintSchema.safeParse(value)
  return parsed.success ? { blueprint: asNew(parsed.data) } : { problem: 'outOfRange' }
}

export const toText = (blueprint: Blueprint) => JSON.stringify(blueprint)

export async function readFile(file: File): Promise<Read> {
  if (file.size > limits.size * 4) return { problem: 'tooLarge' }
  return readText(await file.text())
}

/** The part of a link after the #, which browsers never send to a server. */
export async function toCode(blueprint: Blueprint): Promise<string> {
  const packed = new Blob([toText(blueprint)])
    .stream()
    .pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(packed).arrayBuffer())
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export async function readCode(code: string): Promise<Read> {
  if (code.length > limits.size) return { problem: 'tooLarge' }
  if (!/^[\w-]+$/.test(code)) return { problem: 'notFactory' }
  try {
    const packed = atob(code.replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = Uint8Array.from(packed, (letter) => letter.charCodeAt(0))
    const text = await unpack(bytes)
    return text === undefined ? { problem: 'tooLarge' } : readText(text)
  } catch {
    return { problem: 'notFactory' }
  }
}

/** Stops as soon as it gets too large: a tiny link could unpack into gigabytes. */
async function unpack(bytes: Uint8Array<ArrayBuffer>): Promise<string | undefined> {
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader()
  const decoder = new TextDecoder()
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return text + decoder.decode()
    text += decoder.decode(value, { stream: true })
    if (text.length > limits.size) {
      await reader.cancel()
      return undefined
    }
  }
}
