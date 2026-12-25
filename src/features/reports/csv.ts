import type { ReportTable } from './tables'

/** Spreadsheets in countries with decimal commas expect semicolons between the values. */
export function toCsv({ columns, rows }: ReportTable, decimalComma: boolean): string {
  const separator = decimalComma ? ';' : ','
  const write = (value: string | number | null) => {
    if (value === null) return ''
    if (typeof value === 'number') {
      return decimalComma ? String(value).replace('.', ',') : String(value)
    }
    // A spreadsheet would run text that starts like a formula.
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
    return /["\n\r;,]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
  }
  const lines = [
    columns.map(({ file }) => write(file)),
    ...rows.map(({ cells }) => cells.map(({ raw }) => write(raw))),
  ]
  // The mark at the start tells Excel that the text is UTF-8.
  return `\uFEFF${lines.map((line) => line.join(separator)).join('\r\n')}\r\n`
}

export function download(name: string, content: BlobPart, type: string) {
  const address = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = address
  link.download = name
  link.click()
  // Some browsers start reading only after the click has been handled.
  setTimeout(() => URL.revokeObjectURL(address), 60_000)
}
