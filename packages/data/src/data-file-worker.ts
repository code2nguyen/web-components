import { DataFileError } from './errors.ts'
import { parseDataFile } from './read.ts'
import { packResult, type WorkerReply, type WorkerRequest } from './transfer.ts'
// Not on demand, as in the page: Vite 7 and earlier build a worker as one script by default, and fail on a dynamic import.
import * as xlsx from './xlsx.ts'

const scope = globalThis as unknown as {
  postMessage(reply: WorkerReply): void
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerRequest>) => void): void
}

scope.addEventListener('message', ({ data }) => {
  parseDataFile(data.blob, data.name, data.options, async () => xlsx)
    .then((result) => scope.postMessage(packResult(result)))
    .catch((error: unknown) => {
      // An error loses its class and its fields when it is cloned.
      const { code, message, limit } = error instanceof DataFileError ? error : new DataFileError('malformed', String(error))
      scope.postMessage({ error: { code, message, limit } })
    })
})
scope.postMessage({ ready: true })
