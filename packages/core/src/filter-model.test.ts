import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileFilterCondition, compileFilterGroup, filterConditionComplete } from './filter-model.ts'

test('typed conditions compare numbers, calendar dates and empty values', () => {
  const range = compileFilterCondition({ operator: 'between', value: [2, 10] }, 'number')
  assert.deepEqual(['2', 10, '11', null, '', 'abc'].map(range), [true, true, false, false, false, false])
  const date = compileFilterCondition({ operator: 'eq', value: '2026-12-20' }, 'date')
  assert.equal(date('2026-12-20T14:00:00Z'), true)
  assert.equal(date('2026-12-21'), false)
  assert.equal(date('2026-02-31'), false)
  assert.equal(compileFilterCondition({ operator: 'is_false' }, 'boolean')(false), true)
  assert.equal(compileFilterCondition({ operator: 'empty' }, 'text')(null), true)
  assert.equal(filterConditionComplete({ operator: 'between', value: [0, null] }), false)
  const lastMonth = compileFilterCondition({ operator: 'last', value: { amount: 1, unit: 'month' } }, 'date', new Date('2026-03-31'))
  assert.equal(lastMonth('2026-02-28'), true)
  assert.equal(lastMonth('2026-02-27'), false)
})

test('nested filter builder groups combine, negate and omit empty conditions', () => {
  const predicate = compileFilterGroup<Record<string, unknown>>(
    {
      op: 'and',
      rules: [
        { field: 'name', operator: 'starts_with', value: 'a' },
        {
          op: 'or',
          not: true,
          rules: [
            { field: 'status', operator: 'eq', value: 'closed' },
            { field: 'status', operator: 'eq' },
          ],
        },
      ],
    },
    (rule) => (filterConditionComplete(rule) ? (row) => compileFilterCondition(rule, 'text')(row[rule.field]) : undefined),
  )
  assert.equal(predicate?.({ name: 'Ada', status: 'open' }), true)
  assert.equal(predicate?.({ name: 'Ada', status: 'closed' }), false)
  assert.equal(predicate?.({ name: 'Grace', status: 'open' }), false)
})
