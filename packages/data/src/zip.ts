import { DataFileError } from './errors.ts'

/**
 * The directory of a zip archive, read before anything is unpacked, so that an archive made to expand is refused
 * rather than unpacked. `unpackText` never returns more than an entry declares, so checking the declared sizes is enough.
 */
export interface ZipEntry {
  name: string
  /** 0 stored, 8 deflate. */
  method: number
  offset: number
  compressedSize: number
  size: number
}

const malformed = (message: string, cause?: unknown) => new DataFileError('malformed', message, { cause })

/** The entries by lower-case name: the names of the parts of a workbook are not case-sensitive. */
export function readZipDirectory(bytes: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u64 = (at: number) => Number(view.getBigUint64(at, true))
  const entries = new Map<string, ZipEntry>()
  try {
    // The end record is last, before a comment of at most 64 KB.
    let end = bytes.length - 22
    const first = Math.max(0, end - 0xffff)
    while (end >= first && view.getUint32(end, true) !== 0x06054b50) end--
    if (end < first) throw malformed('The zip archive has no directory.')
    let count = view.getUint16(end + 8, true)
    let at = view.getUint32(end + 16, true)
    if (end >= 20 && view.getUint32(end - 20, true) === 0x07064b50) {
      const zip64 = u64(end - 12)
      if (view.getUint32(zip64, true) === 0x06064b50) {
        count = view.getUint32(zip64 + 32, true)
        at = u64(zip64 + 48)
      }
    }
    const decoder = new TextDecoder()
    for (let i = 0; i < count; i++) {
      if (view.getUint32(at, true) !== 0x02014b50) throw malformed('The directory of the zip archive is damaged.')
      if (view.getUint16(at + 8, true) & 1) throw new DataFileError('encrypted', 'The archive is encrypted.')
      const nameLength = view.getUint16(at + 28, true)
      const extraLength = view.getUint16(at + 30, true)
      const entry: ZipEntry = {
        name: decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength)),
        method: view.getUint16(at + 10, true),
        compressedSize: view.getUint32(at + 20, true),
        size: view.getUint32(at + 24, true),
        offset: view.getUint32(at + 42, true),
      }
      // Zip64: the values that do not fit are in an extra field, in this order. Some writers always use it.
      const extraEnd = at + 46 + nameLength + extraLength
      for (let extra = at + 46 + nameLength; extra + 4 <= extraEnd; extra += 4 + view.getUint16(extra + 2, true)) {
        if (view.getUint16(extra, true) !== 1) continue
        let value = extra + 4
        for (const key of ['size', 'compressedSize', 'offset'] as const) {
          if (entry[key] !== 0xffffffff) continue
          entry[key] = u64(value)
          value += 8
        }
        break
      }
      // Two entries of one name: which one a reader takes is not defined, so what was checked may not be what is read.
      const key = entry.name.toLowerCase()
      if (entries.has(key)) throw malformed(`The archive holds two "${entry.name}" entries.`)
      entries.set(key, entry)
      at = extraEnd + view.getUint16(at + 32, true)
    }
  } catch (error) {
    if (error instanceof DataFileError) throw error
    throw malformed('The zip archive is damaged.', error)
  }
  return entries
}

/** Unpacks one entry as text, a chunk at a time, and never more than the size its directory entry declares. */
export async function unpackText(bytes: Uint8Array<ArrayBuffer>, entry: ZipEntry, onText: (text: string) => void): Promise<void> {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const start = entry.offset + 30 + view.getUint16(entry.offset + 26, true) + view.getUint16(entry.offset + 28, true)
    const data = new Blob([bytes.subarray(start, start + entry.compressedSize)]).stream()
    if (entry.method !== 0 && entry.method !== 8) throw malformed(`Unknown zip compression method ${entry.method}.`)
    const reader = (entry.method === 0 ? data : data.pipeThrough(new DecompressionStream('deflate-raw'))).getReader()
    const decoder = new TextDecoder()
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > entry.size) {
        void reader.cancel().catch(() => {})
        throw malformed(`"${entry.name}" holds more than it declares.`)
      }
      onText(decoder.decode(value, { stream: true }))
    }
    onText(decoder.decode())
  } catch (error) {
    if (error instanceof DataFileError) throw error
    throw malformed(`"${entry.name}" cannot be unpacked.`, error)
  }
}

/** An archive of files that are not compressed, for a reader that takes nothing else. It leaves the checksums at 0. */
export function storeZip(files: [name: string, content: Uint8Array<ArrayBuffer>[]][]): Blob {
  const encoder = new TextEncoder()
  const parts: Uint8Array<ArrayBuffer>[] = []
  const directory: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  // The fields that a local header and a directory entry share, from the version to the length of the extra field.
  const shared = (view: DataView, at: number, size: number, nameLength: number) => {
    view.setUint16(at, 20, true)
    view.setUint32(at + 14, size, true)
    view.setUint32(at + 18, size, true)
    view.setUint16(at + 22, nameLength, true)
  }
  for (const [name, content] of files) {
    const path = encoder.encode(name)
    const size = content.reduce((sum, chunk) => sum + chunk.byteLength, 0)
    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    shared(local, 4, size, path.length)
    const entry = new DataView(new ArrayBuffer(46))
    entry.setUint32(0, 0x02014b50, true)
    entry.setUint16(4, 20, true)
    shared(entry, 6, size, path.length)
    entry.setUint32(42, offset, true)
    parts.push(new Uint8Array(local.buffer), path, ...content)
    directory.push(new Uint8Array(entry.buffer), path)
    offset += 30 + path.length + size
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(
    12,
    directory.reduce((sum, chunk) => sum + chunk.byteLength, 0),
    true,
  )
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...directory, new Uint8Array(end.buffer)])
}
