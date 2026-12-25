import { describe, expect, it } from 'vitest'
import en from './en.json'
import id from './id.json'
import zh from './zh.json'

type Messages = { [key: string]: string | Messages }

function flatten(messages: Messages, prefix = ''): Map<string, string> {
  const flat = new Map<string, string>()
  for (const [key, value] of Object.entries(messages)) {
    if (typeof value === 'string') flat.set(prefix + key, value)
    else for (const [inner, text] of flatten(value, `${prefix}${key}.`)) flat.set(inner, text)
  }
  return flat
}

const placeholders = (text: string) => (text.match(/\{\{[^}]+\}\}/g) ?? []).sort()

const indonesian = flatten(id)

describe.each([
  ['en', flatten(en)],
  ['zh', flatten(zh)],
])('%s.json compared with id.json', (_name, other) => {
  it('has the same keys', () => {
    expect([...other.keys()].sort()).toEqual([...indonesian.keys()].sort())
  })

  it('uses the same placeholders', () => {
    for (const [key, text] of indonesian) {
      expect(placeholders(other.get(key) ?? ''), key).toEqual(placeholders(text))
    }
  })
})

it('has no empty messages', () => {
  for (const messages of [id, en, zh]) {
    for (const [key, text] of flatten(messages)) expect(text.trim(), key).not.toBe('')
  }
})
