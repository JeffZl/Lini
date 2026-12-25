/**
 * PDFs need plain font files, while the app ships compressed web fonts. A WOFF file is
 * the same font with each table packed separately, so unpacking it is enough.
 */
export async function unpackWoff(woff: ArrayBuffer): Promise<Uint8Array> {
  const source = new DataView(woff)
  if (source.getUint32(0) !== 0x774f4646) throw new Error('This is not a WOFF font.')
  const count = source.getUint16(12)
  const tables = await Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const entry = 44 + index * 20
      const offset = source.getUint32(entry + 4)
      const packedLength = source.getUint32(entry + 8)
      const length = source.getUint32(entry + 12)
      const packed = new Uint8Array(woff, offset, packedLength)
      return {
        tag: source.getUint32(entry),
        checksum: source.getUint32(entry + 16),
        data: packedLength < length ? await inflate(packed) : packed,
      }
    }),
  )

  const aligned = (length: number) => Math.ceil(length / 4) * 4
  const headerLength = 12 + count * 16
  const size = tables.reduce((sum, { data }) => sum + aligned(data.length), headerLength)
  const font = new Uint8Array(size)
  const target = new DataView(font.buffer)
  const power = Math.floor(Math.log2(count))
  target.setUint32(0, source.getUint32(4))
  target.setUint16(4, count)
  target.setUint16(6, 2 ** power * 16)
  target.setUint16(8, power)
  target.setUint16(10, count * 16 - 2 ** power * 16)
  let position = headerLength
  tables.forEach(({ tag, checksum, data }, index) => {
    const entry = 12 + index * 16
    target.setUint32(entry, tag)
    target.setUint32(entry + 4, checksum)
    target.setUint32(entry + 8, position)
    target.setUint32(entry + 12, data.length)
    font.set(data, position)
    position += aligned(data.length)
  })
  return font
}

async function inflate(packed: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** The PDF library takes files as base64 text. */
export function toBase64(bytes: Uint8Array): string {
  let text = ''
  const step = 0x8000
  for (let start = 0; start < bytes.length; start += step) {
    text += String.fromCharCode(...bytes.subarray(start, start + step))
  }
  return btoa(text)
}
