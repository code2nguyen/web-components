import { DataFileError, tooLarge } from './errors.ts'
import { parseDataFile, resolveLimits, type ParseOptions } from './read.ts'
import type { DataFile, ReadDataFileOptions } from './types.ts'
import { unpackResult, type WorkerReply, type WorkerRequest } from './transfer.ts'

export { DataFileError, type DataFileErrorCode } from './errors.ts'
export type * from './types.ts'

const loadXlsx = () => import('./xlsx.ts')

const WORKER_THRESHOLD = 256 * 1024
/** After this, the page reads the file: the script that answers may be another one, that never will. */
const WORKER_TIMEOUT = 5000

/** Resolves to `undefined` when the worker cannot start: a bundler that did not emit it, a content security policy, options it cannot be sent. */
function parseInWorker(request: WorkerRequest, signal: AbortSignal | undefined): Promise<DataFile | undefined> {
  return new Promise((resolve, reject) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('./data-file-worker.js', import.meta.url), { type: 'module' })
    } catch {
      resolve(undefined)
      return
    }
    let ready = false
    const settle = (action: () => void) => {
      clearTimeout(timeout)
      worker.terminate()
      signal?.removeEventListener('abort', abort)
      action()
    }
    const abort = () => settle(() => reject(signal!.reason))
    const timeout = setTimeout(() => settle(() => resolve(undefined)), WORKER_TIMEOUT)
    signal?.addEventListener('abort', abort)
    worker.addEventListener('message', ({ data }: MessageEvent<WorkerReply>) => {
      if ('ready' in data) {
        ready = true
        clearTimeout(timeout)
        try {
          worker.postMessage(request)
        } catch {
          // Options that cannot be cloned, such as the reactive proxy of a framework.
          settle(() => resolve(undefined))
        }
      } else if ('result' in data) settle(() => resolve(unpackResult(data)))
      else settle(() => reject(new DataFileError(data.error.code, data.error.message, { limit: data.error.limit })))
    })
    worker.addEventListener('error', (event) => {
      event.preventDefault()
      settle(() => (ready ? reject(new DataFileError('malformed', event.message || 'The worker stopped while reading the file.')) : resolve(undefined)))
    })
  })
}

/**
 * Reads a CSV, TSV or Excel (`.xlsx`) file into columns and rows, in the browser or on a server. Nothing is uploaded.
 *
 * ```ts
 * const { columns, rows } = await readDataFile(file)
 * table.columns = columns
 * table.rows = rows
 * ```
 *
 * Rejects with a {@link DataFileError}, or with the reason of `signal` when it is aborted. What could be worked around
 * is in `warnings`.
 */
export async function readDataFile(source: Blob | ArrayBuffer | Uint8Array<ArrayBuffer>, options: ReadDataFileOptions = {}): Promise<DataFile> {
  const { signal, worker, ...parseOptions }: ReadDataFileOptions & ParseOptions = options
  signal?.throwIfAborted()
  // `input.files[0]` is typed as a file even when none is chosen, and `Blob` would make the text "undefined" of it.
  if (!(source instanceof Blob || ArrayBuffer.isView(source) || Object.prototype.toString.call(source) === '[object ArrayBuffer]')) {
    throw new TypeError('readDataFile() takes a File, a Blob, an ArrayBuffer or a Uint8Array.')
  }
  const blob = source instanceof Blob ? source : new Blob([source])
  const name = 'name' in blob && typeof blob.name === 'string' ? blob.name : ''
  // A mistake of the app, not of the file: a `RangeError`, wherever the file is then read.
  if (options.encoding) new TextDecoder(options.encoding)
  const { bytes } = resolveLimits(options.limits)
  if (blob.size > bytes) throw tooLarge('bytes', bytes)
  if (typeof Worker !== 'undefined' && (worker ?? blob.size > WORKER_THRESHOLD)) {
    const result = await parseInWorker({ blob, name, options: parseOptions }, signal)
    if (result) return result
  }
  try {
    return await parseDataFile(blob, name, parseOptions, loadXlsx)
  } finally {
    // Nothing stops the parser in the page, but an aborted read does not give its result, nor its error.
    signal?.throwIfAborted()
  }
}
