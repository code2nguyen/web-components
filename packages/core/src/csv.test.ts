import assert from 'node:assert/strict'
import { test } from 'node:test'
import { detectDelimiter, detectHeaderDelimiter, parseCsv, readCsv } from './csv.ts'

test('quoted cells hold delimiters, line breaks and doubled quotes', () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","say ""hi"""\r\n"two\nlines",\n\n'), [
    ['a', 'b'],
    ['x, y', 'say "hi"'],
    ['two\nlines', ''],
  ])
})

test('the delimiter is detected outside quotes and the byte-order mark is dropped', () => {
  assert.equal(detectDelimiter('"a,b,c";d;e\n1,2,3,4'), ';')
  assert.equal(detectDelimiter('a\tb'), '\t')
  assert.deepEqual(parseCsv('\ufeffname;amount\nAda;1,5'), [
    ['name', 'amount'],
    ['Ada', '1,5'],
  ])
})

test('readCsv stops at maxRows and reports a missing closing quote', () => {
  assert.deepEqual(readCsv('a\nb\nc', { maxRows: 2 }), { rows: [['a'], ['b']], unterminated: false, truncated: true })
  assert.equal(readCsv('a\nb\n', { maxRows: 2 }).truncated, false)
  const open = readCsv('a,b\n"x,y\nz')
  assert.equal(open.unterminated, true)
  assert.deepEqual(open.rows[1], ['x,y\nz'])
})

test('rows of blank cells do not count towards the limit', () => {
  const { rows, truncated } = readCsv('a,b\n,\n, \n1,2\n,\n', { maxRows: 3 })
  assert.deepEqual([rows, truncated], [[['a', 'b'], [], [], ['1', '2'], []], false])
  assert.equal(readCsv('a\n1\n2\n3', { maxRows: 3 }).truncated, true)
  assert.deepEqual(readCsv('a,b\n,\n').rows, [
    ['a', 'b'],
    ['', ''],
  ])
})

test('a quote inside a cell does not hide the delimiters after it', () => {
  assert.equal(detectDelimiter('Size 12";n\n1;2'), ';')
  assert.equal(detectDelimiter('x;"a,b"'), ';')
  assert.equal(detectDelimiter('"a;b;c",d'), ',')
  assert.equal(detectDelimiter('name, "city; state; zip"'), ',')
  assert.equal(detectHeaderDelimiter('Pipes 12" wide\nid;n\n1;2', { headerRow: 1 }), ';')
})

test('the delimiter of the header line follows the rows, and is not the decimal mark', () => {
  assert.equal(detectHeaderDelimiter('""\nid;n\n1;2'), ';')
  assert.equal(detectHeaderDelimiter('""\nTitle\nid;n\n1;2', { headerRow: 1 }), ';')
  assert.equal(detectHeaderDelimiter('1,5;2,5;3,5', { decimal: ',' }), ';')
  assert.equal(detectHeaderDelimiter('name,price\nx,"1,5"', { decimal: ',' }), ',')
  assert.notEqual(detectHeaderDelimiter('montant\n1,5', { decimal: ',' }), ',')
  assert.notEqual(detectHeaderDelimiter('1,5\n2,5', { decimal: ',' }), ',')
})

test('the lines after the header settle which delimiter it is', { timeout: 5000 }, () => {
  assert.equal(detectHeaderDelimiter('1,5;2,5\n3,5;4,5'), ';')
  assert.equal(detectHeaderDelimiter('Price, EUR;Qty, pcs\n1;2'), ';')
  assert.equal(detectHeaderDelimiter('a,b;c\n1,2\n3,4'), ',')
  assert.equal(detectHeaderDelimiter('Montant, EUR;Libelle\n1,50;abc\n2,75;def'), ';')
  assert.equal(detectHeaderDelimiter('Nom;Prix, TTC\nx;1,50\ny;2,00'), ';')
  assert.equal(detectHeaderDelimiter('Montant, EUR;Libelle\n1,50;"Vis, acier"\n2,75;"Clou, fer"'), ';')
  assert.equal(detectHeaderDelimiter('Prix, TTC;Nom\n1,50 €;x\n2,75 €;y'), ';')
  assert.equal(detectHeaderDelimiter('Nom, prenom;Age\nDupont, J;5'), ';')
  assert.equal(detectHeaderDelimiter('1,Ada,a;b\n2,Bob,c;d'), ',')
  assert.equal(detectHeaderDelimiter('id,name,tags|roles\n1,Ada,a|b'), ',')
  assert.equal(detectHeaderDelimiter('1\tAda\ta;b\n2\tBob\tc;d'), '\t')
  assert.equal(detectHeaderDelimiter(`${'1'.repeat(500_000)},x`, { decimal: ',' }), ',')
})

test('a decimal comma can still be the delimiter, when the lines say so', () => {
  const detect = (text: string) => detectHeaderDelimiter(text, { decimal: ',' })
  assert.equal(detect('id,Total; EUR\n1,"2,5"\n2,"3,5"'), ',')
  assert.equal(detect('a,b;c\n1,2\n3,4'), ',')
  assert.equal(detect('Nom, prenom;Age\nDupont, J;5'), ';')
  assert.equal(detect('Montant, EUR;Libelle\n1,50;abc'), ';')
  assert.equal(detect('1,5;2,5\n3,5;4,5'), ';')
  assert.notEqual(detect('1,5\n2,5'), ',')
  assert.notEqual(detect('Prix, EUR\n1,5\n2,5'), ',')
  assert.equal(detect('id,count\n1,2\n30,45'), ',')
  assert.equal(detect('Amount, EUR;Tax, EUR\n1.234,50;200,10\n2.234,50;300,10'), ';')
  assert.equal(detect('Nom, Prenom;Prix, EUR\nDupont, Jean;12,50'), ';')
  assert.equal(detectHeaderDelimiter('1 234,50;2 345,60;3 456,70\n1 234,50;2 345,60;3 456,70'), ';')
  assert.notEqual(detect('Prix, EUR\n1,50 €\n"2,50"\n3'), ',')
  assert.equal(detect('2024,2025\n"1,5","2,5"\n"1,6","2,7"'), ',')
})
