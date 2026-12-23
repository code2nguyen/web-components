import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'

// The recipe is the only reference an agent has for `@c2n/data`: what it names must exist, and nothing may be missing.
const read = (path: string) => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8')
const recipe = read('packages/tools/skill/skills/c2n-components/references/connect-data.md')

/** The string members of a union type, comments left out. */
function members(source: string, type: string): string[] {
  const body = source.slice(source.indexOf(`export type ${type} =`)).split(/\n(?=export |\n(?!\s))/)[0]
  const found = [...body.replace(/\/\*\*[\s\S]*?\*\//g, '').matchAll(/'([^']+)'/g)].map((match) => match[1])
  assert.ok(found.length > 1, type)
  return found
}

/** The property names of an interface. */
function keys(source: string, name: string): string[] {
  const body = source.slice(source.indexOf(`export interface ${name} `)).split('\n}')[0]
  const found = [...body.replace(/\/\*\*[\s\S]*?\*\//g, '').matchAll(/^ {2}(\w+)\??:/gm)].map((match) => match[1])
  assert.ok(found.length > 1, name)
  return found
}

test('the recipe names every option, limit, error, warning and operator', () => {
  const types = read('packages/data/src/types.ts')
  const rest = read('packages/data/src/rest-types.ts')
  const names = [
    ...members(read('packages/data/src/errors.ts'), 'DataFileErrorCode'),
    ...members(types, 'DataFileWarningCode'),
    ...members(types, 'DataFileColumnType'),
    ...members(read('packages/core/src/filter-model.ts'), 'FilterOperator'),
    ...keys(types, 'ReadDataFileOptions'),
    ...keys(types, 'DataFileLimits'),
    ...keys(types, 'DataFile'),
    ...keys(rest, 'RestTableSourceOptions'),
    ...['url', 'method', 'fetch', 'serialize', 'errorMessage'],
    ...keys(rest, 'RestQuery'),
    ...['restTableSource', 'restListSource', 'toFormErrors', 'DataSourceError', 'readDataFile', 'DataFileError'],
  ]
  const missing = names.filter((name) => !new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(recipe))
  assert.deepEqual(missing, [])
})

test('the amount and date functions of the recipe work', async () => {
  const block = recipe.split('```ts\n').find((part) => part.startsWith('export function parseAmount'))!
  const code = stripTypeScriptTypes(block.split('```')[0])
  const { parseAmount, parseDay } = await import(`data:text/javascript,${encodeURIComponent(code)}`)
  for (const [text, amount] of [
    ['1234.5', 1234.5],
    ['1 234,50', 1234.5],
    ['1\u202f234,5', 1234.5],
    ['1.234,50', 1234.5],
    ['-3', -3],
    ['', undefined],
    ['1 2', undefined],
    ['12abc', undefined],
    ['1,2,3', undefined],
    ['1e9', undefined],
    ['3.3000000000000003', 3.3],
    ['1.234,5', 1234.5],
    ['1.50,00', undefined],
    ['1.2,3', undefined],
    ['1,234.50', undefined],
    ['1.234', undefined],
    ['1.500', undefined],
    ['12.000', undefined],
    ['1,000', undefined],
    ['1.234.500,00', 1234500],
    ['0.500', 0.5],
  ]) {
    assert.equal(parseAmount(text), amount, String(text))
  }
  for (const [text, day] of [
    ['2026-04-03', '2026-04-03'],
    ['03/04/2026', '2026-04-03'],
    ['3/4/2026', '2026-04-03'],
    ['03.04.2026', '2026-04-03'],
    ['3-4-2026', '2026-04-03'],
    ['2026-04-03T09:30:00', '2026-04-03'],
    ['03/04/2026 09:30', '2026-04-03'],
    ['03/04.2026', undefined],
    ['31/02/2026', undefined],
    ['2026-02-30', undefined],
    ['', undefined],
    ['2026', undefined],
  ]) {
    assert.equal(parseDay(text), day, String(text))
  }
})
