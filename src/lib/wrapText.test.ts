import { describe, expect, it } from 'vitest'
import { wrapText } from './wrapText'

const tenPerLetter = (text: string) => text.length * 10

describe('wrapText', () => {
  it('keeps short text on one line', () => {
    expect(wrapText('Cetak', 100, 2, tenPerLetter)).toEqual(['Cetak'])
  })

  it('breaks at spaces', () => {
    expect(wrapText('Potong dan segel', 100, 2, tenPerLetter)).toEqual(['Potong dan', 'segel'])
  })

  it('breaks Chinese between characters', () => {
    expect(wrapText('切割封口机', 30, 2, tenPerLetter)).toEqual(['切割封', '口机'])
  })

  it('shortens what does not fit', () => {
    expect(wrapText('Pengemasan', 60, 2, tenPerLetter)).toEqual(['Penge…'])
    expect(wrapText('aa bb cc dd', 50, 1, tenPerLetter)).toEqual(['aa b…'])
  })

  it('handles empty text', () => {
    expect(wrapText('', 50, 2, tenPerLetter)).toEqual([])
  })
})
