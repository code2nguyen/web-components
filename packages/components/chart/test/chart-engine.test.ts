import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { setChartEngine } from '../src/chart-engine.ts'
import { chartEngine } from '../src/engines/engine-choice.ts'

afterEach(() => setChartEngine('default'))

test('uPlot and ECharts draw until the app asks for the built-in engine', () => {
  assert.equal(chartEngine(), 'default')
  setChartEngine('native')
  assert.equal(chartEngine(), 'native')
  setChartEngine('default')
  assert.equal(chartEngine(), 'default')
})

test('the choice holds for another copy of the package on the page', async () => {
  const copy = (await import(`../src/chart-engine.ts?copy=${'2'}`)) as typeof import('../src/chart-engine.ts')
  assert.notEqual(copy.setChartEngine, setChartEngine)
  copy.setChartEngine('native')
  assert.equal(chartEngine(), 'native')
})
