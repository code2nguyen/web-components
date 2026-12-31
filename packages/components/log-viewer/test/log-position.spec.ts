import { expect, test } from '@playwright/test'
import { LineIndex, textLayout, textLines } from '../src/log-position'

test('binary lookup handles different heights and exact boundaries', () => {
  const index = new LineIndex()
  ;[20, 100, 40].forEach((height) => index.append(height))
  expect(index.offsets).toEqual([0, 20, 120, 160])
  expect([0, 19, 20, 119, 120, 160].map((offset) => index.at(offset))).toEqual([0, 0, 1, 1, 2, 2])
  expect(new LineIndex().at(0)).toBe(0)
})

test('text layout preserves newlines, empty lines and unicode, and uses measured glyph widths', () => {
  const measure = (text: string) => [...text].reduce((width, glyph) => width + (glyph === 'W' ? 2 : 1), 0)
  expect(textLines('WWii\n\n🙂x', 3, measure, true)).toEqual(['W', 'Wi', 'i', '', '🙂x'])
  expect(textLines('a\r\nb\t\n', 20, measure, false)).toEqual(['a', 'b    ', ''])
  expect(textLines('long', 1, measure, false)).toEqual(['long'])
})

test('a wrapped line breaks after a space, and inside a word only when the word is wider than the line', () => {
  const measure = (text: string) => [...text].length
  expect(textLines('POST /charge 502, no answer in 5 s', 12, measure, true)).toEqual(['POST /charge ', '502, no ', 'answer in 5 ', 's'])
  expect(textLines('see abcdefghijklmnop now', 8, measure, true)).toEqual(['see ', 'abcdefgh', 'ijklmnop ', 'now'])
  // An indentation is not a place to break, and nothing is lost.
  expect(textLines('    abcdefgh', 8, measure, true)).toEqual(['    abcd', 'efgh'])
  // Spaces at the edge stay on their line, however many.
  expect(textLines('four     five', 4, measure, true)).toEqual(['four     ', 'five'])
  const layout = textLayout('one two  three four', 7, measure, true)
  expect(layout.lines.join('')).toBe('one two  three four')
  expect(layout.starts).toEqual(layout.lines.map((_, index) => layout.lines.slice(0, index).join('').length))
})

test('a message with a very long run of spaces wraps at once', () => {
  const measure = (text: string) => [...text].length
  const started = performance.now()
  expect(textLines(`a${' '.repeat(200_000)}b`, 80, measure, true)).toHaveLength(2)
  expect(performance.now() - started).toBeLessThan(2000)
})

test('no wrapped line is wider than the column, also when a wide letter follows a break', () => {
  const measure = (text: string) => [...text].reduce((size, glyph) => size + (glyph === 'W' ? 4 : 1), 0)
  for (const line of textLines('- abcdefghW and WWWaWbWcW', 10, measure, true)) expect(measure(line.trimEnd())).toBeLessThanOrEqual(10)
})
