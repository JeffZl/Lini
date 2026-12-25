import { describe, expect, it } from 'vitest'
import { pickLanguage } from './languages'

describe('pickLanguage', () => {
  it('uses the saved choice first', () => {
    expect(pickLanguage('zh', ['en-US'])).toBe('zh')
  })

  it('follows the browser on a first visit', () => {
    expect(pickLanguage(null, ['en-US', 'id'])).toBe('en')
    expect(pickLanguage(null, ['zh-CN'])).toBe('zh')
    expect(pickLanguage(null, ['fr-FR', 'zh-TW'])).toBe('zh')
    expect(pickLanguage(null, ['in-ID'])).toBe('id')
  })

  it('falls back to Indonesian', () => {
    expect(pickLanguage(null, ['fr-FR'])).toBe('id')
    expect(pickLanguage('klingon', [])).toBe('id')
  })
})
