import assert from 'node:assert/strict'
import { test } from 'node:test'
import { packResult, unpackResult } from '../src/transfer.ts'
import { SheetExtent } from '../src/xlsx.ts'
import { DataFileError, readDataFile, type DataFile, type ReadDataFileOptions } from '../src/file.ts'
import { sheetRows, workbook, workbookFiles, zip, type TestCell } from './workbook.ts'

const csv = (text: string, options?: ReadDataFileOptions, name = 'data.csv') => readDataFile(new File([text], name), options)
const types = ({ columns }: DataFile) => Object.fromEntries(columns.map(({ field, type }) => [field, type]))
const fails = (read: Promise<unknown>, code: string, limit?: string) =>
  assert.rejects(read, (error: unknown) => {
    assert.ok(error instanceof DataFileError, String(error))
    assert.deepEqual([error.code, error.limit], [code, limit])
    return true
  })

test('a CSV and an .xlsx of the same content give the same columns and rows', async () => {
  const text =
    'id,name,amount,paid,due,seen\n00123,Ada,10.5,true,2026-03-15,2026-03-15T09:30:00\nA7,"Grace, H.",-3,false,2026-04-01,2026-04-01T18:00:00\nB8,,,,,\n'
  const bytes = workbook([
    {
      name: 'Data',
      rows: sheetRows([
        ['id', 'name', 'amount', 'paid', 'due', 'seen'],
        ['00123', 'Ada', { v: 10.5, f: '21/2' }, true, { v: 46096, s: 1 }, { v: 46096.395833333336, s: 2 }],
        ['A7', 'Grace, H.', -3, false, { v: 46113, s: 1 }, { v: 46113.75, s: 2 }],
        ['B8'],
      ]),
    },
  ])
  const fromCsv = await csv(text)
  const fromXlsx = await readDataFile(new File([bytes], 'data.xlsx'))
  assert.deepEqual(types(fromCsv), { id: 'text', name: 'text', amount: 'number', paid: 'boolean', due: 'date', seen: 'datetime' })
  assert.deepEqual(fromCsv.rows[0], { id: '00123', name: 'Ada', amount: 10.5, paid: true, due: '2026-03-15', seen: '2026-03-15T09:30:00' })
  assert.deepEqual(fromXlsx.columns, fromCsv.columns)
  assert.deepEqual(fromXlsx.rows, fromCsv.rows)
  assert.deepEqual([fromXlsx.format, fromXlsx.sheets, fromXlsx.sheet, fromCsv.format, fromCsv.sheets], ['xlsx', ['Data'], 'Data', 'csv', []])
  assert.deepEqual([...fromXlsx.warnings, ...fromCsv.warnings], [])
})

test('values that would lose something as a number, or are ambiguous, stay text', async () => {
  const file = await csv('zip,phone,account,day,exp,mixed\n01234,+33612,12345678901234567890,03/04/2026,1E5,1\n75001,+44,1,04/04/2026,2E5,n/a')
  assert.deepEqual(new Set(Object.values(types(file))), new Set(['text']))
  assert.equal(file.rows[0].account, '12345678901234567890')
  assert.equal(file.rows[0].mixed, '1')
})

test('a date column formats as its own day in a time zone west of UTC', async () => {
  const { columns, rows } = await csv('due\n2026-03-15')
  const zone = process.env.TZ
  process.env.TZ = 'America/New_York'
  try {
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat('en', { dateStyle: 'medium', ...options }).format(new Date(rows[0].due as string))
    assert.equal(format({}), 'Mar 14, 2026')
    assert.equal(format(columns[0].formatOptions!), 'Mar 15, 2026')
  } finally {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  }
})

test('decimal, dateOrder and types read what cannot be inferred, and report what does not fit', async () => {
  const text = 'montant;jour;code;qte\n1,5;03/04/2026;007;1\n-20;31/12/2026;8;beaucoup\n'
  const file = await csv(text, { decimal: ',', dateOrder: 'dmy', types: { code: 'number', qte: 'number' } })
  assert.deepEqual(file.rows, [
    { montant: 1.5, jour: '2026-04-03', code: 7, qte: 1 },
    { montant: -20, jour: '2026-12-31', code: 8, qte: null },
  ])
  assert.deepEqual(file.warnings, [{ code: 'invalid-value', count: 1, column: 'qte', row: 1 }])
  assert.equal((await csv('d\n03/04/2026', { dateOrder: 'mdy' })).rows[0].d, '2026-03-04')
  assert.equal((await csv('d\n31/02/2026', { dateOrder: 'dmy' })).columns[0].type, 'text')
})

test('headers become unique keys that a table can read', async () => {
  const file = await csv('a,a,a (2),,Rev. 2026,__proto__,\n1,2,3,4,5,6,\n')
  const fields = file.columns.map(({ field }) => field)
  assert.equal(new Set(fields).size, 6)
  assert.deepEqual(fields, ['a', 'a (3)', 'a (2)', 'Column 4', 'Rev 2026', 'proto'])
  assert.deepEqual(
    file.columns.map(({ header }) => header),
    ['a', 'a', 'a (2)', 'Column 4', 'Rev. 2026', '__proto__'],
  )
  assert.deepEqual(Object.values(file.rows[0]), [1, 2, 3, 4, 5, 6])
  assert.equal(Object.getPrototypeOf(file.rows[0]), Object.prototype)
  assert.deepEqual(
    file.warnings.map(({ code }) => code),
    Array(4).fill('renamed-column'),
  )
})

test('headerRow picks the header, and false reads every row as data', async () => {
  assert.deepEqual((await csv('Report\nid,n\n1,2', { headerRow: 1 })).rows, [{ id: 1, n: 2 }])
  const bare = await csv('1,2\n3,4', { headerRow: false })
  assert.deepEqual(bare.rows, [
    { 'Column 1': 1, 'Column 2': 2 },
    { 'Column 1': 3, 'Column 2': 4 },
  ])
  assert.deepEqual(bare.warnings, [])
  const offset = workbook([{ name: 'S', rows: '<row r="3"><c r="B3" t="inlineStr"><is><t>x</t></is></c></row><row r="4"><c r="B4"><v>1</v></c></row>' }])
  assert.deepEqual((await readDataFile(offset)).rows, [{ x: 1 }])
})

test('uneven lines keep their extra cells, and a missing quote is reported', async () => {
  const file = await csv('a,b\n1,2,3\n4\n5,6')
  assert.deepEqual(file.rows, [
    { a: 1, b: 2, 'Column 3': 3 },
    { a: 4, b: null, 'Column 3': null },
    { a: 5, b: 6, 'Column 3': null },
  ])
  assert.deepEqual(file.warnings[0], { code: 'uneven-rows', count: 2, row: 0 })
  assert.equal((await csv('a,b\n"1,2\n3,4')).warnings[0].code, 'unclosed-quote')
})

test('encodings: byte-order marks, UTF-8, and a guess for what is not UTF-8', async () => {
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('é\tb\nü\t1', 'utf16le')])
  assert.deepEqual((await readDataFile(new Uint8Array(utf16))).rows, [{ é: 'ü', b: 1 }])
  assert.deepEqual((await csv('\ufeffé\nü')).rows, [{ é: 'ü' }])
  const latin = await readDataFile(new Uint8Array(Buffer.from('é\n\x80', 'latin1')))
  assert.deepEqual(latin.rows, [{ é: '€' }])
  assert.deepEqual(latin.warnings, [{ code: 'encoding-guessed', count: 1 }])
  assert.deepEqual((await readDataFile(new Uint8Array(Buffer.from('é\nü', 'latin1')), { encoding: 'iso-8859-1' })).warnings, [])
})

test('formats: the extension of a TSV, a sep= line, an empty file', async () => {
  const tsv = await csv('a,b\tc\n1\t2', {}, 'x.tsv')
  assert.deepEqual([tsv.format, tsv.rows], ['tsv', [{ 'a,b': 1, c: 2 }]])
  assert.deepEqual((await csv('sep=;\na,x;b\n1;2')).rows, [{ 'a,x': 1, b: 2 }])
  assert.deepEqual([(await csv('')).columns, (await csv('')).rows], [[], []])
  assert.deepEqual(
    (await csv('a,b')).columns.map(({ field }) => field),
    ['a', 'b'],
  )
})

test('a workbook: sheet choice, hidden sheets, names with entities, errors and times', async () => {
  const bytes = workbook([
    { name: 'Lists', state: 'hidden', rows: sheetRows([['h'], [1]]) },
    {
      name: 'R&amp;D &#233;',
      rows: sheetRows([
        ['t', 'e', 'space'],
        [{ v: 0.5, s: 3 }, { v: '#DIV/0!', t: 'e' }, ' x '],
      ]),
    },
    { name: 'Third', rows: sheetRows([['z'], [3]]) },
  ])
  const file = await readDataFile(bytes)
  assert.deepEqual([file.sheet, file.sheets], ['R&D é', ['Lists', 'R&D é', 'Third']])
  assert.deepEqual(file.rows, [{ t: '12:00:00', e: null, space: ' x ' }])
  assert.deepEqual(file.warnings, [{ code: 'error-value', count: 1 }])
  assert.deepEqual((await readDataFile(bytes, { sheet: 0 })).rows, [{ h: 1 }])
  assert.deepEqual((await readDataFile(bytes, { sheet: 'Third' })).rows, [{ z: 3 }])
  await fails(readDataFile(bytes, { sheet: 'Nope' }), 'sheet-not-found')
  await fails(readDataFile(bytes, { sheet: 3 }), 'sheet-not-found')
})

test('times and durations of a workbook are not dates', async () => {
  const rows = sheetRows([
    ['at', 'worked', 'seen'],
    [
      { v: 0.5, s: 3 },
      { v: 1.5, s: 4 },
      { v: 46096.5, s: 5 },
    ],
    [null, { v: 100.25, s: 4 }],
  ])
  for (const date1904 of [false, true]) {
    const file = await readDataFile(workbook([{ name: 'S', rows }], { date1904 }))
    assert.deepEqual(
      file.rows.map(({ at, worked }) => [at, worked]),
      [
        ['12:00:00', '36:00:00'],
        [null, '2406:00:00'],
      ],
    )
    assert.deepEqual(types(file), { at: 'text', worked: 'text', seen: 'datetime' })
  }
})

test('dates and times keep what the workbook holds', async () => {
  const read = async (cells: TestCell[]) =>
    (await readDataFile(workbook([{ name: 'S', rows: sheetRows([['x'], ...cells.map((cell) => [cell])]) }]))).rows.map(({ x }) => x)
  // A moment shown as a time only, as `=NOW()` often is.
  assert.deepEqual(await read([{ v: 46096.5, s: 3 }]), ['12:00:00'])
  // On both sides of the 29 February 1900 that Excel counts.
  assert.deepEqual(
    await read([
      { v: 59.5, s: 4 },
      { v: 60.5, s: 4 },
      { v: -0.5, s: 4 },
    ]),
    ['1428:00:00', '1452:00:00', '-12:00:00'],
  )
  assert.deepEqual(
    await read([
      { v: 83.4 / 86400, s: 6 },
      { v: 83.44 / 86400, s: 6 },
    ]),
    ['00:01:23.400', '00:01:23.440'],
  )
  // 15 digits, as Excel writes 09:30:00, and a real fraction of a second.
  assert.deepEqual(
    await read([
      { v: 46096.3958333333, s: 2 },
      { v: 46096.39584201389, s: 2 },
    ]),
    ['2026-03-15T09:30:00', '2026-03-15T09:30:00.750'],
  )
  assert.deepEqual(
    await read([
      { v: -18000, s: 1 },
      { v: 1, s: 1 },
      { v: 61, s: 1 },
    ]),
    ['1850-09-18', '1900-01-01', '1900-03-01'],
  )
  assert.deepEqual(await read([{ v: '1850-09-18', t: 'd' }]), ['1850-09-18'])
  assert.deepEqual(
    await read([
      { v: '06:00:00.000', t: 'd' },
      { v: '00:00:00.000', t: 'd' },
    ]),
    ['06:00:00', '00:00:00'],
  )
  // A date format on what is not a date.
  assert.deepEqual(
    await read([
      { v: 46096, s: 1 },
      { v: 0, s: 1 },
      { v: 46097, s: 1 },
    ]),
    ['2026-03-15', '2026-03-16'],
  )
  assert.deepEqual(
    await read([
      { v: 555123456, s: 1 },
      { v: 20260315, s: 1 },
    ]),
    [555123456, 20260315],
  )
})

test('only the sheet that was checked is read', async () => {
  const small = sheetRows([['a'], ['small']])
  const big = sheetRows([['a'], ['big']])
  const limits = { rows: 5 }
  const twins = workbook([
    { name: 'S', rows: big, state: 'hidden' },
    { name: 'S', rows: small },
  ])
  assert.deepEqual((await readDataFile(twins, { limits })).rows, [{ a: 'small' }])
  assert.deepEqual((await readDataFile(twins, { sheet: 0 })).rows, [{ a: 'big' }])
  // One relation with two targets: which one counts is up to the reader.
  const files = workbookFiles([{ name: 'S', rows: small }])
  const far = '<row r="1"><c r="XFD1048576"><v>1</v></c></row>'
  const crafted: [string, string][] = files.map(([name, xml]) => [
    name,
    name.endsWith('.rels') ? xml.replace('Target=', 'x:Target="worksheets/far.xml" Target=') : xml,
  ])
  crafted.push(['xl/worksheets/far.xml', `<worksheet><sheetData>${far}</sheetData></worksheet>`])
  assert.deepEqual((await readDataFile(zip(crafted))).rows, [{ a: 'small' }])
  const escaped = await readDataFile(workbook([{ name: 'a_x0041_b', rows: small }]), { sheet: 'aAb' })
  assert.deepEqual([escaped.sheets, escaped.rows], [['aAb'], [{ a: 'small' }]])
})

test('small files made to be slow are not', { timeout: 20_000 }, async () => {
  const files = workbookFiles([{ name: 'S', rows: sheetRows([['a'], ...Array(4000).fill([{ v: 0, t: 's' }])]) }])
  files.push(['xl/sharedStrings.xml', `<sst><si><t xml:space="preserve">${' '.repeat(5_000_000)}</t></si></sst>`])
  assert.deepEqual((await readDataFile(zip(files))).rows, [])
  const format = files.map(([name, xml]): [string, string] => [name, name === 'xl/styles.xml' ? xml.replace('[h]:mm', '['.repeat(500_000)) : xml])
  await readDataFile(zip(format))
  assert.equal((await csv(`a${' '.repeat(500_000)}b\n1`)).rows.length, 1)
})

test('parts are found, and their size counted, wherever the workbook puts them', async () => {
  const rename = (from: string, to: string) => (files: [string, string][]) =>
    files.map(([name, xml]): [string, string] => [name.replace(from, to), xml.replace(from, to)])
  const files = workbookFiles([{ name: 'S', rows: sheetRows([['a'], ['x'.repeat(100_000)]]) }])
  const moved = rename('worksheets/sheet1.xml', 'worksheets/sheet1.dat')(files)
  await fails(readDataFile(zip(moved), { limits: { unpackedBytes: 50_000 } }), 'too-large', 'unpackedBytes')
  const main: [string, string][] = rename('workbook.xml', 'workbook2.xml')(files)
  main.push(['_rels/.rels', '<Relationships><Relationship Id="r" Type="http://x/officeDocument" Target="/xl/workbook2.xml"/></Relationships>'])
  assert.equal((await readDataFile(zip(main))).rows.length, 1)
})

test('the formats of conditional formatting are not those of the cells', async () => {
  const files = workbookFiles([{ name: 'S', rows: sheetRows([['x'], [{ v: 46096.5, s: 5 }]]) }])
  const dxfs = '<dxfs><dxf><numFmt numFmtId="165" formatCode="0.00"/></dxf></dxfs></styleSheet>'
  const edited = files.map(([name, xml]): [string, string] => [name, xml.replace('</styleSheet>', dxfs)])
  assert.deepEqual((await readDataFile(zip(edited))).rows, [{ x: '2026-03-15T12:00:00' }])
})

test('an aborted read gives the reason, not the error of the file', async () => {
  const controller = new AbortController()
  const result = readDataFile(new File(['PK\x03\x04 damaged'], 'a.xlsx'), { signal: controller.signal })
  controller.abort(new Error('stopped'))
  await assert.rejects(result, { message: 'stopped' })
})

test('rows of errors and of formulas without a result are kept', async () => {
  const rows = sheetRows([
    ['a'],
    [1],
    [{ v: '#N/A', t: 'e' }],
    [3],
    [{ v: '', f: 'A1' }],
    [{ v: '', f: 'A1', t: 'str' }],
    [{ v: 5, f: 'A1' }],
    [{ v: '', f: 'A1' }],
  ])
  const file = await readDataFile(workbook([{ name: 'S', rows }]))
  assert.deepEqual(
    file.rows.map(({ a }) => a),
    [1, null, 3, null, 5, null],
  )
  assert.deepEqual(file.warnings, [
    { code: 'error-value', count: 1 },
    { code: 'missing-result', count: 2 },
  ])
  const text = await readDataFile(workbook([{ name: 'S', rows: '<row r="1"><c r="A1"><v>1</v></c></row><row r="2"><c r="A2" t="str"><f>B1</f></c></row>' }]))
  assert.deepEqual([text.rows, text.warnings], [[{ '1': null }], [{ code: 'missing-result', count: 1 }]])
})

test('the case of the name of a part does not matter', async () => {
  const files = workbookFiles([{ name: 'S', rows: sheetRows([['a'], [1]]) }])
  assert.deepEqual((await readDataFile(zip(files.map(([name, xml]) => [name.replace('sheet1', 'Sheet1'), xml])))).rows, [{ a: 1 }])
  await fails(readDataFile(zip([...files, ['XL/workbook.xml', '<workbook/>']])), 'malformed')
})

test('what is wrong outside the content of the file is told apart', async () => {
  const gone = new File(['a\n1'], 'a.csv')
  gone.arrayBuffer = () => Promise.reject(new DOMException('Changed', 'NotReadableError'))
  await fails(readDataFile(gone), 'unreadable')
  await assert.rejects(csv('a\n1', { encoding: 'nope' }), RangeError)
})

test('a result crosses to the page unchanged, each long text once', () => {
  const text = 'x'.repeat(2000)
  const file = {
    name: '',
    format: 'csv' as const,
    sheets: [],
    columns: [],
    rows: [
      { a: text, b: 1 },
      { a: text, b: null },
    ],
    warnings: [],
  }
  const columns = ['a', 'b'].map((field) => ({ field, header: field, type: 'text' as const, filterType: 'text' as const }))
  const packed = packResult({ ...file, columns })
  assert.ok(JSON.stringify(packed).length < 3000)
  assert.deepEqual(unpackResult(structuredClone(packed)), { ...file, columns })
})

test('shared strings keep the text of CDATA and around comments', async () => {
  const files = workbookFiles([{ name: 'S', rows: '<row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c></row>' }])
  files.push(['xl/sharedStrings.xml', '<sst><si><t>n</t></si><si><t><![CDATA[Ada & <co>]]><!-- x --> Ltd</t></si></sst>'])
  assert.deepEqual((await readDataFile(zip(files))).rows, [{ n: 'Ada & <co> Ltd' }])
})

test('a decimal comma is not taken for the delimiter', async () => {
  assert.deepEqual((await csv('name,price\nx,"1,5"', { decimal: ',' })).rows, [{ name: 'x', price: 1.5 }])
  assert.deepEqual((await csv('montant\n1,5', { decimal: ',' })).rows, [{ montant: 1.5 }])
  assert.deepEqual((await csv('1,5\n2,5', { decimal: ',', headerRow: false })).rows, [{ 'Column 1': 1.5 }, { 'Column 1': 2.5 }])
  assert.deepEqual((await csv('1,5;2,5\n3,5;4,5', { headerRow: false, decimal: ',' })).rows, [
    { 'Column 1': 1.5, 'Column 2': 2.5 },
    { 'Column 1': 3.5, 'Column 2': 4.5 },
  ])
})

test('a header without results does not make the first record the header', async () => {
  const rows = sheetRows([
    [
      { v: '', f: 'X!A1' },
      { v: '#REF!', t: 'e' },
    ],
    ['Ada', 1],
    ['Bob', 2],
  ])
  assert.deepEqual((await readDataFile(workbook([{ name: 'S', rows }]))).rows, [
    { 'Column 1': 'Ada', 'Column 2': 1 },
    { 'Column 1': 'Bob', 'Column 2': 2 },
  ])
})

test('values that a number would change stay text', async () => {
  const rows = `<row r="1"><c r="A1" t="str"><v>id</v></c></row><row r="2"><c r="A2"><v>12345678901234567</v></c></row>`
  assert.deepEqual((await readDataFile(workbook([{ name: 'S', rows }]))).rows, [{ id: '12345678901234567' }])
  // Version numbers look like amounts: only the app can tell.
  assert.deepEqual((await csv('v\n1.9\n1.10', { types: { v: 'text' } })).rows, [{ v: '1.9' }, { v: '1.10' }])
  // Amounts, and what a program writes for a number.
  assert.deepEqual((await csv('v\n12.50\n3.5\n1.25')).rows, [{ v: 12.5 }, { v: 3.5 }, { v: 1.25 }])
  assert.deepEqual((await csv('v\n1.0\n2.25')).rows, [{ v: 1 }, { v: 2.25 }])
})

test('numbers as programs write them are numbers', async () => {
  assert.deepEqual(
    (await csv('v\n1e-05\n0.10000000000000001\n3.1415926535897931\n1.5E+3\n10')).rows.map(({ v }) => v),
    [1e-5, 0.1, Math.PI, 1500, 10],
  )
  assert.equal((await csv('v\n1E5')).columns[0].type, 'text')
  for (const long of ['12345678901234567.0', '1234567890123456.70']) assert.deepEqual((await csv(`v\n${long}`)).rows, [{ v: long }])
})

test('`types` does not reach another column of the same header', async () => {
  const file = await csv('amount,amount\n5,late', { types: { amount: 'number' } })
  assert.deepEqual(file.rows, [{ amount: 5, 'amount (2)': 'late' }])
})

test('a header past the end of the file is told', async () => {
  assert.deepEqual((await csv('a,b\n1,2', { headerRow: 9 })).warnings, [{ code: 'missing-header', count: 1 }])
  assert.deepEqual((await csv('')).warnings, [])
})

test('a time may have one digit for its hour after any date', async () => {
  const at = async (text: string) => (await csv(`at\n${text}`)).rows.map((row) => row.at)
  assert.deepEqual(await at('2026-03-15 9:30\n2026-03-15 10:30\n2026-03-15 9:30 PM\n2026-03-15 9:30Z'), [
    '2026-03-15T09:30',
    '2026-03-15T10:30',
    '2026-03-15T21:30',
    '2026-03-15T09:30Z',
  ])
})

test('a date format may escape the point before the milliseconds', async () => {
  const format = String.raw`yyyy\-mm\-dd\ hh:mm:ss\.000`
  const rows = '<row r="1"><c r="A1" t="str"><v>at</v></c></row><row r="2"><c r="A2" s="5"><v>46096.5</v></c></row>'
  const files = workbookFiles([{ name: 'S', rows }]).map(([name, xml]) => [name, xml.replace('&quot;le &quot;dd/mm/yyyy hh:mm', format)] as [string, string])
  assert.deepEqual((await readDataFile(zip(files))).rows, [{ at: '2026-03-15T12:00:00' }])
})

test('a comment before the rows is skipped, one among them is refused', async () => {
  const edit = (from: string, to: string) =>
    zip(workbookFiles([{ name: 'S', rows: sheetRows([['a'], [1]]) }]).map(([name, xml]) => [name, name.includes('sheet1.xml') ? xml.replace(from, to) : xml]))
  const comment = `<!-- <sheetData> - ${'x'.repeat(200_000)} --><?made by?>`
  assert.deepEqual((await readDataFile(edit('<sheetData>', `${comment}<sheetData>`))).rows, [{ a: 1 }])
  await assert.rejects(readDataFile(edit('<sheetData>', '<sheetData><!-- x -->')), { code: 'malformed' })
})

test('a format with conditions does not lose the date', async () => {
  const rows = '<row r="1"><c r="A1" t="str"><v>at</v></c></row><row r="2"><c r="A2" s="5"><v>45000</v></c></row>'
  const files = workbookFiles([{ name: 'S', rows }]).map(
    ([name, xml]) => [name, xml.replace('&quot;le &quot;dd/mm/yyyy hh:mm', '[&lt;1]h:mm;d/m/y')] as [string, string],
  )
  assert.deepEqual((await readDataFile(zip(files))).rows, [{ at: '2023-03-15' }])
})

test('a time below zero keeps its sign', async () => {
  const rows = '<row r="1"><c r="A1" t="str"><v>t</v></c></row><row r="2"><c r="A2" s="3"><v>-0.25</v></c></row>'
  assert.deepEqual((await readDataFile(zip(workbookFiles([{ name: 'S', rows }])))).rows, [{ t: '-06:00:00' }])
})

test('what is no file is refused, not read as text', async () => {
  for (const source of [undefined, null, 'a,b', {}]) await assert.rejects(readDataFile(source as unknown as Blob), TypeError)
  const bytes = new TextEncoder().encode('a\n1')
  for (const source of [bytes, bytes.buffer, new Blob([bytes])]) assert.deepEqual((await readDataFile(source)).rows, [{ a: 1 }])
})

test('a cell too far from the data is told as such', async () => {
  const rows = `<row r="1"><c r="A1"><v>1</v></c><c r="XFD1"><v>1</v></c></row><row r="2001"><c r="A2001"><v>1</v></c></row>`
  const bytes = zip(workbookFiles([{ name: 'S', rows }]))
  await assert.rejects(readDataFile(bytes), { code: 'too-large', limit: 'cells', message: /too far apart/ })
  assert.equal((await readDataFile(bytes, { limits: { cells: 10_000_000 } })).columns.length, 2)
})

test('`dateOrder` covers dates with a time', async () => {
  const file = await csv('d\n03/04/2026 10:30\n4/4/2026 9:05 PM', { dateOrder: 'dmy' })
  assert.deepEqual(file.rows, [{ d: '2026-04-03T10:30' }, { d: '2026-04-04T21:05' }])
  assert.equal(file.columns[0].type, 'datetime')
  assert.deepEqual((await csv('d\n03/04/2026 10:30', { dateOrder: 'mdy', types: { d: 'date' } })).rows, [{ d: '2026-03-04' }])
  assert.equal((await csv('d\n03/04/2026 25:30', { dateOrder: 'dmy' })).columns[0].type, 'text')
})

test('`types` takes the header as the file has it, even when its field differs', async () => {
  const file = await csv('Ver.,n\n1.9,1\n1.10,2', { types: { 'Ver.': 'text' } })
  assert.deepEqual(file.rows, [
    { Ver: '1.9', n: 1 },
    { Ver: '1.10', n: 2 },
  ])
})

test('a point that may separate thousands does not make a number', async () => {
  assert.deepEqual((await csv('prix;nom\n1.234;a\n900;b')).rows, [
    { prix: '1.234', nom: 'a' },
    { prix: '900', nom: 'b' },
  ])
  assert.deepEqual((await csv('prix;nom\n1.234;a\n2.5;b')).rows[0], { prix: 1.234, nom: 'a' })
  assert.deepEqual((await csv('prix;nom\n1.234;a', { decimal: '.' })).rows, [{ prix: 1.234, nom: 'a' }])
  assert.deepEqual((await csv('price,name\n1.234,a')).rows, [{ price: 1.234, name: 'a' }])
})

test('only the rows of a sheet are read, not the elements of the same name after them', async () => {
  const edit = (rows: string, tail: string) =>
    zip(
      workbookFiles([{ name: 'S', rows }]).map(([name, xml]) => [name, name.includes('sheet1.xml') ? xml.replace('</sheetData>', `</sheetData>${tail}`) : xml]),
    )
  const rows = `${sheetRows([['a'], [1]])}<row r="1048576" ht="5"/>`
  assert.deepEqual((await readDataFile(edit(rows, '<controls><xdr:row>2</xdr:row></controls>'))).rows, [{ a: 1 }])
  assert.deepEqual((await readDataFile(edit(rows, '<row r="1048576"><c r="XFD1048576"><v>1</v></c></row>'))).rows, [{ a: 1 }])
  // Empty, as writers that never close a tag in place have it.
  const styled = Array.from({ length: 2000 }, (_, i) => `<row r="${i + 3}"><c r="XFD${i + 3}" s="1"></c></row>`).join('')
  assert.deepEqual((await readDataFile(edit(sheetRows([['a'], [1]]) + styled, ''))).rows, [{ a: 1 }])
})

test('shared strings are read, rich text included', async () => {
  const files = workbookFiles([{ name: 'S', rows: '<row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" t="s"><v>1</v></c></row>' }])
  files.push(['xl/sharedStrings.xml', '<sst><si><t>h\u00e9</t></si><si><r><t>one </t></r><r><t>two</t></r></si></sst>'])
  assert.deepEqual((await readDataFile(zip(files))).rows, [{ 'h\u00e9': 'one two' }])
})

test('blank lines at the end of a CSV are not rows, and empty columns do not rename the others', async () => {
  assert.deepEqual((await csv(`a,b\n1,2\n${',\n'.repeat(20)}`, { limits: { rows: 10 } })).rows, [{ a: 1, b: 2 }])
  assert.deepEqual((await csv('1,,00123', { headerRow: false })).rows, [{ 'Column 1': 1, 'Column 3': '00123' }])
})

test('the delimiter is that of the header line, not of a title or a blank line above it', async () => {
  assert.deepEqual((await csv('Report, 2026\n\nid;n\n1;2', { headerRow: 1 })).rows, [{ id: 1, n: 2 }])
  assert.deepEqual((await csv('"Title\nmore",\nid;n\n1;2', { headerRow: 1 })).rows, [{ id: 1, n: 2 }])
  assert.equal((await csv('\n\nid;n')).columns.length, 2)
  assert.deepEqual((await csv('\r\n\r\nid;n\r\n1;2')).rows, [{ id: 1, n: 2 }])
})

test('a fraction written in full is a number, an integer too long is not', async () => {
  assert.deepEqual((await csv('x\n0.30000000000000004\n1.5')).rows, [{ x: 0.30000000000000004 }, { x: 1.5 }])
  assert.equal((await csv('x\n12345678901234568')).columns[0].type, 'text')
  assert.deepEqual((await csv('x\n1.5000000000\n1234567.1234500000\n0.5000000000000000')).rows, [{ x: 1.5 }, { x: 1234567.12345 }, { x: 0.5 }])
})

test('a workbook with the 1904 date system, and one written with Zip64', async () => {
  const rows = sheetRows([['d'], [{ v: 45000, s: 1 }]])
  assert.equal((await readDataFile(workbook([{ name: 'S', rows }], { date1904: true }))).rows[0].d, '2027-03-16')
  assert.equal((await readDataFile(zip(workbookFiles([{ name: 'S', rows }]), { zip64: true }))).rows[0].d, '2023-03-15')
})

test('limits refuse a file rather than shorten it', async () => {
  const text = 'a,b\n1,2\n3,4\n'
  assert.equal((await csv(text, { limits: { rows: 2, columns: 2, cells: 4 } })).rows.length, 2)
  await fails(csv(text, { limits: { rows: 1 } }), 'too-large', 'rows')
  await fails(csv(text, { limits: { columns: 1 } }), 'too-large', 'columns')
  await fails(csv(text, { limits: { cells: 3 } }), 'too-large', 'cells')
  await fails(csv(text, { limits: { bytes: 5 } }), 'too-large', 'bytes')
  // Lines of delimiters are read before they are dropped: they must not hide the rows after them.
  await fails(csv('a,b\n,\n,\n,\n1,2\n3,4\n5,6\n7,8', { limits: { rows: 3 } }), 'too-large', 'rows')
})

test('hostile workbooks are refused before they are unpacked or filled in', async () => {
  const sheet = (rows: string) => workbook([{ name: 'S', rows }])
  const cell = (address: string) => `<row><c r="${address}"><v>1</v></c></row>`
  await fails(readDataFile(sheet(cell('XFD1048576'))), 'too-large', 'cells')
  // Not a reference the parser would read differently.
  await fails(readDataFile(sheet(cell('&#88;FD1048576'))), 'malformed')
  await fails(readDataFile(sheet(cell('A1048577'))), 'malformed')
  // Ways to show the parser a cell that a careless check would miss.
  const far = (xml: string) => `<row r="1"><c r="A1"><v>1</v></c></row>${xml}`
  await fails(readDataFile(sheet(far('<row><c x:r="XFD1048576"><v>1</v></c></row>'))), 'too-large', 'cells')
  await fails(readDataFile(sheet(far('<é:row><é:c r="XFD1048576"><v>1</v></é:c></é:row>'))), 'too-large', 'cells')
  for (const xml of [
    '<row><c s="0"r="XFD1048576"><v>1</v></c></row>',
    '<row><c r=XFD1048576><v>1</v></c></row>',
    `<row><c x="<row r='1'>" r="XFD1048576"><v>1</v></c></row>`,
    '<!-- <row r="1"> --><row/>',
    '<!-- x="1"><row/>-->',
    '<![CDATA[ x="1"><row/>]]>',
    '<?p x="1"><row/>?>',
  ])
    await fails(readDataFile(sheet(far(xml))), 'malformed')
  await fails(readDataFile(sheet('<row r="1048576"><c r="XFD1"><v>1</v></c></row>')), 'malformed')

  const files = workbookFiles([{ name: 'S', rows: sheetRows([['a'], [1]]) }])
  const bomb: [string, string][] = [...files, ['xl/sharedStrings.xml', ' '.repeat(5_000_000)]]
  await fails(readDataFile(zip(bomb), { limits: { unpackedBytes: 1_000_000 } }), 'too-large', 'unpackedBytes')
  await fails(readDataFile(zip(bomb, { declare: { 'xl/sharedStrings.xml': 100 } }), { limits: { unpackedBytes: 1_000_000 } }), 'malformed')
  await fails(readDataFile(zip([...files, files[4]])), 'malformed')
})

test('a sheet list in a comment is not one, and an index made to be slow is not', { timeout: 10_000 }, async () => {
  const files = workbookFiles([{ name: 'S', rows: sheetRows([['a'], [1]]) }])
  const edit = (change: (xml: string) => string) => zip(files.map(([name, xml]) => [name, name === 'xl/workbook.xml' ? change(xml) : xml]))
  const commented = edit((xml) => xml.replace('<sheets>', '<!-- <sheet name="Old" r:id="rId1"/> --><sheets>'))
  assert.deepEqual((await readDataFile(commented)).sheets, ['S'])
  for (const slow of ['<!--', '<sheet name="']) await assert.rejects(readDataFile(edit(() => slow.repeat(300_000))), DataFileError)
})

test('a long text is scanned once, not once per chunk', { timeout: 10_000 }, async () => {
  const long = 'a'.repeat(20_000_000)
  assert.equal(String((await readDataFile(workbook([{ name: 'S', rows: sheetRows([['t'], [long]]) }]))).rows[0].t).length, long.length)
})

test('the scan counts the cells of a sheet, not its closing tags', () => {
  const extent = new SheetExtent()
  extent.add('<sheetData><row r="1"><c r="A1"><v>1</v></c><c><v>2</v></c></row><row><c><v>3</v></c><c><v>4</v></c></row></sheetData>')
  extent.end()
  assert.equal(extent.count, 4)
})

test('a sheet of exactly the cell limit is read', async () => {
  const bytes = workbook([
    {
      name: 'S',
      rows: sheetRows([
        ['a', 'b', 'c'],
        [1, 2, 3],
        [4, 5, 6],
      ]),
    },
  ])
  assert.equal((await readDataFile(bytes, { limits: { cells: 6 } })).rows.length, 2)
  await fails(readDataFile(bytes, { limits: { cells: 5 } }), 'too-large', 'cells')
})

test('styled empty cells far below the data do not count', async () => {
  const styled = Array.from({ length: 3000 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>1</v></c><c r="XFD${i + 1}" s="1"/></row>`).join('')
  assert.equal((await readDataFile(workbook([{ name: 'S', rows: styled }]), { limits: { cells: 3000 } })).rows.length, 2999)
  const bytes = workbook([{ name: 'S', rows: `${sheetRows([['a'], [1]])}<row r="1048576"><c r="A1048576" s="1"/></row>` }])
  assert.deepEqual((await readDataFile(bytes, { limits: { rows: 5 } })).rows, [{ a: 1 }])
})

test('other files are named for what they are', async () => {
  const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...Array(64).fill(0)])
  await fails(readDataFile(new File([ole], 'old.xls')), 'unsupported-format')
  await fails(readDataFile(new File([ole, Buffer.from('EncryptedPackage', 'utf16le')], 'locked.xlsx')), 'encrypted')
  await fails(readDataFile(new File(['<html><table>'], 'export.xls')), 'unsupported-format')
  await fails(readDataFile(zip([['word/document.xml', '<x/>']])), 'unsupported-format')
  await fails(readDataFile(new Uint8Array([1, 0, 2, 0])), 'unsupported-format')
  await fails(csv('a\n1', { format: 'xlsx' }), 'unsupported-format')
  await fails(readDataFile(workbook([{ name: 'S', rows: '' }]).slice(0, 300)), 'malformed')
})

test('an aborted read rejects with the reason of the signal', async () => {
  const reason = new Error('changed my mind')
  await assert.rejects(csv('a\n1', { signal: AbortSignal.abort(reason) }), reason)
  const controller = new AbortController()
  const read = csv('a\n1', { signal: controller.signal })
  controller.abort(reason)
  await assert.rejects(read, reason)
})

test('spaces between thousands make a number when it has a fraction, or when the column is declared one', async () => {
  const text = 'a;b;c;d\n1 234,50;-12\u202f345\u202f678,9;552 100 554;1 23,5\n7;1\u00a0000,00;732 829 320;2'
  const { rows } = await csv(text, { decimal: ',' })
  assert.deepEqual(rows[0], { a: 1234.5, b: -12345678.9, c: '552 100 554', d: '1 23,5' })
  assert.deepEqual(rows[1], { a: 7, b: 1000, c: '732 829 320', d: '2' })
  const declared = await csv(text, { decimal: ',', types: { c: 'number', d: 'number' } })
  assert.deepEqual([declared.rows[0].c, declared.rows[0].d], [552100554, null])
  assert.deepEqual((await csv('p,q\n1 234.50,x')).rows, [{ p: 1234.5, q: 'x' }])
  // Without the decimal comma, nothing is guessed.
  assert.equal((await csv('p;q\n1 234,50;x')).rows[0].p, '1 234,50')
})
