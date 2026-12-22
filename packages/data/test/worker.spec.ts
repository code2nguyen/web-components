import { expect, test, type Page } from '@playwright/test'
import { sheetRows, workbook } from './workbook'

/** The part of `readDataFile` that Node has no equivalent of: the worker, and what happens when it cannot run. */

const bytes = [
  ...workbook([
    {
      name: 'Data',
      rows: sheetRows([
        ['id', 'due'],
        ['007', { v: 45000, s: 1 }],
      ]),
    },
  ]),
]
const rows = [{ id: '007', due: '2023-03-15' }]

/** `script` replaces the worker's own. */
async function open(page: Page, script?: string) {
  await page.addInitScript((script) => {
    const NativeWorker = window.Worker
    window.workers = 0
    window.answered = false
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(script ?? url, options)
        window.workers++
        this.addEventListener('message', ({ data }) => (window.answered ||= 'result' in data || 'error' in data))
      }
    }
  }, script)
  await page.goto('/tests/health.html')
}

declare global {
  interface Window {
    workers: number
    /** Whether a worker sent a result or an error, rather than the page finding it. */
    answered: boolean
  }
}

/** Reads in the page, and says whether a worker did it or the page. */
function read(page: Page, content: number[], options: { worker?: boolean; sheet?: string; abort?: boolean } = {}) {
  return page.evaluate(
    async ({ content, options: { abort, ...options }, module }) => {
      const { readDataFile, DataFileError } = (await import(/* @vite-ignore */ module)) as typeof import('../src/file')
      window.answered = false
      const controller = new AbortController()
      const result = readDataFile(new File([new Uint8Array(content)], 'data.xlsx'), { ...options, signal: controller.signal })
      if (abort) controller.abort(new Error('stopped'))
      const outcome = await result.then(
        ({ rows }) => ({ rows }),
        (error) => ({ error: error instanceof DataFileError ? error.code : error.message }),
      )
      return { ...outcome, workers: window.workers, answered: window.answered }
    },
    { content, options, module: '/packages/data/src/file.ts' },
  )
}

test('a worker reads the file, and its errors keep their code', async ({ page }) => {
  await open(page)
  expect(await read(page, bytes, { worker: true })).toEqual({ rows, workers: 1, answered: true })
  expect(await read(page, bytes, { worker: true, sheet: 'Nope' })).toEqual({ error: 'sheet-not-found', workers: 2, answered: true })
  expect(await read(page, bytes, { worker: true, abort: true })).toEqual({ error: 'stopped', workers: 3, answered: false })
})

test('options that cannot be sent to the worker are used in the page', async ({ page }) => {
  await open(page)
  const result = await page.evaluate(async (module) => {
    const { readDataFile } = (await import(/* @vite-ignore */ module)) as typeof import('../src/file')
    const types = new Proxy({ id: 'text' as const }, {})
    return (await readDataFile(new File(['id\n7'], 'data.csv'), { worker: true, types })).rows
  }, '/packages/data/src/file.ts')
  expect(result).toEqual([{ id: '7' }])
})

test('a small file is read in the page', async ({ page }) => {
  await open(page)
  expect(await read(page, bytes)).toEqual({ rows, workers: 0, answered: false })
})

test('the page reads the file when the worker script cannot be loaded', async ({ page }) => {
  await open(page, '/no-such-worker.js')
  expect(await read(page, bytes, { worker: true })).toEqual({ rows, workers: 1, answered: false })
})

test('the page reads the file when another script answers in place of the worker', async ({ page }) => {
  await open(page, 'data:text/javascript,addEventListener("message", () => {})')
  expect(await read(page, bytes, { worker: true })).toEqual({ rows, workers: 1, answered: false })
})
