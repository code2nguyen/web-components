import { crc32, deflateRawSync } from 'node:zlib'

/** Writes small `.xlsx` files for the tests, down to the bytes a hostile one would hold. */

interface ZipOptions {
  /** The unpacked size to declare for an entry, instead of the real one. */
  declare?: Record<string, number>
  /** Put every size and offset in the Zip64 extra field, as Apache POI's streaming writer does. */
  zip64?: boolean
}

export function zip(files: [name: string, content: string][], { declare = {}, zip64 = false }: ZipOptions = {}): Uint8Array<ArrayBuffer> {
  const local: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const [name, content] of files) {
    const data = Buffer.from(content)
    const packed = deflateRawSync(data)
    const size = declare[name] ?? data.length
    const path = Buffer.from(name)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0)
    header.writeUInt16LE(20, 4)
    header.writeUInt16LE(8, 8)
    header.writeUInt32LE(crc32(data), 14)
    header.writeUInt32LE(packed.length, 18)
    header.writeUInt32LE(size, 22)
    header.writeUInt16LE(path.length, 26)
    const extra = Buffer.alloc(zip64 ? 28 : 0)
    if (zip64) {
      extra.writeUInt16LE(1, 0)
      extra.writeUInt16LE(24, 2)
      extra.writeBigUInt64LE(BigInt(size), 4)
      extra.writeBigUInt64LE(BigInt(packed.length), 12)
      extra.writeBigUInt64LE(BigInt(offset), 20)
    }
    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(20, 4)
    entry.writeUInt16LE(20, 6)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt32LE(crc32(data), 16)
    entry.writeUInt32LE(zip64 ? 0xffffffff : packed.length, 20)
    entry.writeUInt32LE(zip64 ? 0xffffffff : size, 24)
    entry.writeUInt16LE(path.length, 28)
    entry.writeUInt16LE(extra.length, 30)
    entry.writeUInt32LE(zip64 ? 0xffffffff : offset, 42)
    local.push(header, path, packed)
    central.push(entry, path, extra)
    offset += header.length + path.length + packed.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...local, directory, end]))
}

export interface TestSheet {
  name: string
  /** The rows of the sheet: XML of `<row>` elements. */
  rows: string
  state?: string
}

/** Styles a cell can name: 1 is a date, 2 a date and time, 3 a time, 4 a duration, 5 a custom date and time, 6 minutes with fractions of a second. */
const STYLES =
  '<numFmts count="2"><numFmt numFmtId="164" formatCode="[h]:mm"/><numFmt numFmtId="165" formatCode="&quot;le &quot;dd/mm/yyyy hh:mm"/></numFmts><cellXfs count="7"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="22"/><xf numFmtId="20"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="47"/></cellXfs>'

export function workbookFiles(sheets: TestSheet[], { date1904 = false } = {}): [string, string][] {
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const relations = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  return [
    ['[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'],
    [
      'xl/workbook.xml',
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="${main}" xmlns:r="${relations}"><workbookPr${date1904 ? ' date1904="1"' : ''}/><sheets>${sheets
        .map(({ name, state }, i) => `<sheet name="${name}" sheetId="${i + 1}"${state ? ` state="${state}"` : ''} r:id="rId${i + 1}"/>`)
        .join('')}</sheets></workbook>`,
    ],
    [
      'xl/_rels/workbook.xml.rels',
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets
        .map((_, i) => `<Relationship Id="rId${i + 1}" Type="${relations}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
        .join('')}<Relationship Id="rId99" Type="${relations}/styles" Target="styles.xml"/></Relationships>`,
    ],
    ['xl/styles.xml', `<styleSheet xmlns="${main}">${STYLES}</styleSheet>`],
    ...sheets.map(({ rows }, i): [string, string] => [
      `xl/worksheets/sheet${i + 1}.xml`,
      `<worksheet xmlns="${main}"><sheetData>${rows}</sheetData></worksheet>`,
    ]),
  ]
}

export const workbook = (sheets: TestSheet[], options?: { date1904?: boolean }) => zip(workbookFiles(sheets, options))

export type TestCell = string | number | boolean | null | { v: number | string; s?: number; t?: string; f?: string }

/** Rows of cells as sheet XML. `null` leaves the cell out. */
export function sheetRows(rows: TestCell[][]): string {
  return rows
    .map((cells, r) => {
      const xml = cells.map((cell, c) => {
        const address = `r="${String.fromCharCode(65 + c)}${r + 1}"`
        if (cell === null) return ''
        if (typeof cell === 'string') return `<c ${address} t="inlineStr"><is><t xml:space="preserve">${cell}</t></is></c>`
        if (typeof cell === 'number') return `<c ${address}><v>${cell}</v></c>`
        if (typeof cell === 'boolean') return `<c ${address} t="b"><v>${Number(cell)}</v></c>`
        return `<c ${address}${cell.s ? ` s="${cell.s}"` : ''}${cell.t ? ` t="${cell.t}"` : ''}>${cell.f ? `<f>${cell.f}</f>` : ''}<v>${cell.v}</v></c>`
      })
      return `<row r="${r + 1}">${xml.join('')}</row>`
    })
    .join('')
}
