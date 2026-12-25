import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'
import type { ReportTable } from './tables'

const table = (raws: (string | number | null)[][]): ReportTable => ({
  id: 'machines',
  title: 'Machines',
  columns: [
    { label: 'Name', file: 'Name', numeric: false },
    { label: 'Share', file: 'Share (%)', numeric: true },
  ],
  rows: raws.map((raw, index) => ({
    key: String(index),
    cells: raw.map((value) => ({ text: 'shown', raw: value })),
  })),
})

describe('toCsv', () => {
  it('writes plain numbers, and leaves out what is missing', () => {
    expect(
      toCsv(
        table([
          ['Filler', 88.4],
          ['Capper', null],
        ]),
        false,
      ),
    ).toBe('\uFEFFName,Share (%)\r\nFiller,88.4\r\nCapper,\r\n')
  })

  it('uses semicolons where a comma marks decimals', () => {
    expect(toCsv(table([['Pengisi', 88.4]]), true)).toBe('\uFEFFName;Share (%)\r\nPengisi;88,4\r\n')
  })

  it('quotes separators and quotes, and defuses formulas', () => {
    const csv = toCsv(
      table([
        ['a, "b"', 1],
        ['=1+1', 2],
      ]),
      false,
    )
    expect(csv).toContain('"a, ""b""",1')
    expect(csv).toContain("'=1+1,2")
  })
})
