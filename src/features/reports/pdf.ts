import barlow from '@fontsource/barlow/files/barlow-latin-400-normal.woff?url'
import barlowBold from '@fontsource/barlow/files/barlow-latin-600-normal.woff?url'
import noto from '@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-400-normal.woff?url'
import notoBold from '@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-600-normal.woff?url'
import { jsPDF } from 'jspdf'
import type { ReportBar } from '@/model/report'
import { toBase64, unpackWoff } from './font'
import type { ReportTable } from './tables'

/** Loaded only when someone asks for a PDF. */

export interface ReportDocument {
  factory: string
  title: string
  period: string
  /** Says on every page that nothing in it is real. */
  mark: string
  notes: string[]
  tables: ReportTable[]
  bars: readonly ReportBar[]
  chinese: boolean
}

const margin = 40
const rowHeight = 15
const ink = '#1a2022'
const faint = '#525c5e'
const line = '#c9cfcd'

export async function makePdf(content: ReportDocument): Promise<ArrayBuffer> {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const width = pdf.internal.pageSize.getWidth() - margin * 2
  const bottom = pdf.internal.pageSize.getHeight() - margin - 20
  // A name typed in the builder can be Chinese in any language of the app.
  const chinese = content.chinese || /[\u3400-\u9fff]/.test(JSON.stringify(content))
  const files = chinese ? [noto, notoBold] : [barlow, barlowBold]
  await Promise.all(
    files.map(async (address, index) => {
      const answer = await fetch(address)
      if (!answer.ok) throw new Error('A font could not be loaded.')
      const name = `${index}.ttf`
      pdf.addFileToVFS(name, toBase64(await unpackWoff(await answer.arrayBuffer())))
      pdf.addFont(name, 'text', index === 0 ? 'normal' : 'bold')
    }),
  )
  pdf.setProperties({ title: `${content.title}, ${content.period}`, subject: content.mark })

  const write = (
    text: string,
    x: number,
    y: number,
    { size = 9, bold = false, color = ink, right = false } = {},
  ) => {
    pdf.setFont('text', bold ? 'bold' : 'normal')
    pdf.setFontSize(size)
    pdf.setTextColor(color)
    pdf.text(text, x, y, right ? { align: 'right' } : {})
  }
  const rule = (y: number) => {
    pdf.setDrawColor(line)
    pdf.setLineWidth(0.5)
    pdf.line(margin, y, margin + width, y)
  }

  let y = margin + 12
  const makeRoom = (height: number) => {
    if (y + height <= bottom) return false
    pdf.addPage()
    y = margin + 12
    return true
  }

  write(content.factory, margin, y, { size: 11, color: faint })
  write(content.mark, margin + width, y, { size: 11, bold: true, right: true })
  y += 26
  write(content.title, margin, y, { size: 20, bold: true })
  y += 18
  write(content.period, margin, y, { size: 11 })
  y += 12

  const drawBars = (names: string[]) => {
    const height = 64
    const highest = Math.max(
      1,
      ...content.bars.map(({ good, target }) => Math.max(good, target ?? 0)),
    )
    const step = width / Math.max(1, content.bars.length)
    const thick = Math.min(step - 3, 36)
    content.bars.forEach(({ good, target }, index) => {
      const x = margin + step * index + (step - thick) / 2
      const tall = (good / highest) * height
      pdf.setFillColor(faint)
      pdf.rect(x, y + height - tall, thick, tall, 'F')
      pdf.setFont('text', 'normal')
      pdf.setFontSize(7)
      pdf.setTextColor(faint)
      pdf.text(names[index] ?? '', x + thick / 2, y + height + 10, { align: 'center' })
      if (target === null) return
      const level = y + height - (target / highest) * height
      pdf.setDrawColor(ink)
      pdf.setLineWidth(1.5)
      pdf.line(x - 3, level, x + thick + 3, level)
    })
    y += height
    rule(y)
    y += 16
  }

  for (const table of content.tables) {
    if (table.rows.length === 0) continue
    // Every column gets the room its widest text needs, and an equal part of what is left.
    pdf.setFont('text', 'normal')
    pdf.setFontSize(9)
    const needed = table.columns.map(({ label }, index) =>
      Math.max(
        ...[label, ...table.rows.map(({ cells }) => cells[index]?.text ?? '')].map((text) =>
          pdf.getTextWidth(text),
        ),
      ),
    )
    const spare = width - needed.reduce((sum, value) => sum + value, 0)
    const gap = Math.min(70, spare / Math.max(1, needed.length - 1))
    /** The right edge of a column, counted from the right side of the page. */
    const right = (index: number) =>
      margin + width - needed.slice(index + 1).reduce((sum, value) => sum + value + gap, 0)
    const header = () => {
      table.columns.forEach(({ label }, index) => {
        const x = index === 0 ? margin : right(index)
        write(label, x, y, { size: 8, color: faint, right: index > 0 })
      })
      rule(y + 5)
      y += rowHeight
    }

    const chart = table.id === 'output' ? 86 : 0
    makeRoom(40 + chart + rowHeight * Math.min(4, table.rows.length + 1))
    y += 20
    write(table.title, margin, y, { size: 12, bold: true })
    if (table.note) {
      write(table.note, margin + width, y, { size: 8, color: faint, right: true })
    }
    y += chart ? 10 : 18
    if (chart) {
      drawBars(table.rows.map(({ cells }) => cells[0]?.text ?? ''))
      y += 12
    }
    header()
    for (const { cells } of table.rows) {
      if (makeRoom(rowHeight)) header()
      cells.forEach(({ text }, index) => {
        const x = index === 0 ? margin : right(index)
        write(text, x, y, { right: index > 0 })
      })
      rule(y + 5)
      y += rowHeight
    }
  }

  y += 4
  for (const note of content.notes) {
    pdf.setFont('text', 'normal')
    pdf.setFontSize(8)
    const lines = pdf.splitTextToSize(note, width) as string[]
    makeRoom(lines.length * 11)
    for (const text of lines) {
      write(text, margin, y, { size: 8, color: faint })
      y += 11
    }
  }

  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page)
    const foot = bottom + 20
    write(content.mark, margin, foot, { size: 8, bold: true })
    write(`${page} / ${pages}`, margin + width, foot, { size: 8, color: faint, right: true })
  }
  return pdf.output('arraybuffer')
}
