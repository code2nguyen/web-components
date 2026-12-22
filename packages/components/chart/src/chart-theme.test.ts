import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const src = import.meta.dirname
const read = (extension: string) =>
  readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith(extension) && !name.endsWith('.test.ts'))
    .map((name) => ({ name, text: readFileSync(join(src, name), 'utf8') }))

test('every chart variable a script reads is known to the theme, so a class that changes it redraws the chart', () => {
  const theme = readFileSync(join(src, 'chart-theme.ts'), 'utf8')
  const listed = new Set(theme.slice(theme.indexOf('SCRIPT_VARIABLES'), theme.indexOf('const variableNames')).match(/--c2-chart[\w-]+/g))
  assert.ok(listed.size > 0)

  const missing: string[] = []
  for (const { name, text } of read('.ts')) {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')
    for (const [variable] of code.matchAll(/--c2-chart[\w-]*--[a-z][\w-]*/g)) if (!listed.has(variable)) missing.push(`${variable} (${name})`)
  }
  assert.deepEqual(missing, [])
})
