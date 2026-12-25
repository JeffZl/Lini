import { describe, expect, it } from 'vitest'
import { templates } from '@/templates'
import { copyFactory, limits, type Blueprint } from '@/templates/custom'
import { startOf } from './edit'
import { longestLink, newId, readCode, readText, toCode, toText } from './share'

const copies = templates.map((template) =>
  copyFactory(template, newId(), 'Salinan', (key) => key.slice(-30), startOf),
)
const pack = async (text: string) => {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}
const withoutId = (blueprint: Blueprint) => ({ ...blueprint, id: '', version: 0 })

describe('sharing a factory', () => {
  it('comes back the same from a link, as a factory of its own', async () => {
    for (const copy of copies) {
      const code = await toCode(copy)
      expect(code.length).toBeLessThan(longestLink)
      const read = await readCode(code)
      if ('problem' in read) throw new Error(read.problem)
      expect(withoutId(read.blueprint)).toEqual(withoutId(copy))
      expect(read.blueprint.id).not.toBe(copy.id)
    }
  })

  it('comes back the same from a file', () => {
    const [copy] = copies
    if (!copy) throw new Error('no copy')
    const read = readText(toText(copy))
    expect('blueprint' in read && withoutId(read.blueprint)).toEqual(withoutId(copy))
  })

  it.each([
    ['nothing', '', 'notFactory'],
    ['other text', 'hello world', 'notFactory'],
    ['a link that was cut off', 'q1ZKzs', 'notFactory'],
    ['a very long link', 'a'.repeat(limits.size + 1), 'tooLarge'],
  ])('refuses %s', async (_name, code, problem) => {
    expect(await readCode(code)).toEqual({ problem })
  })

  it('refuses a small link that unpacks into something huge', async () => {
    const code = await pack('0'.repeat(20_000_000))
    expect(code.length).toBeLessThan(limits.size)
    expect(await readCode(code)).toEqual({ problem: 'tooLarge' })
  })

  it('refuses numbers and names outside the limits', async () => {
    const [copy] = copies
    const [first] = copy?.machines ?? []
    if (!copy || !first) throw new Error('no copy')
    for (const broken of [
      { ...copy, name: 'x'.repeat(100) },
      { ...copy, machines: [{ ...first, perHour: 1e12 }] },
      { ...copy, machines: [{ ...first, to: { machine: 'constructor', input: 0 } }] },
      {
        ...copy,
        machines: Array.from({ length: 200 }, (_, index) => ({ ...first, id: `m${index + 1}` })),
      },
    ]) {
      const read = await readCode(await pack(JSON.stringify(broken)))
      expect('problem' in read).toBe(true)
    }
    expect(await readCode(await pack('{"a":1}'))).toEqual({ problem: 'notFactory' })
  })
})
