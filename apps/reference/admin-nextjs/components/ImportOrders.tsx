'use client'

import { DataFileError, readDataFile } from '@c2n/data/file.js'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { messageOf, sendJson } from '@/lib/api'
import { useElementProperties } from './c2n/element-bindings'
import { useCustomEvent } from './c2n/useCustomEvent'

const FIELDS = [
  { key: 'number', label: 'Number', required: true, aliases: ['order', 'order number', 'reference'] },
  { key: 'customer', label: 'Customer', required: true, aliases: ['name', 'client'] },
  { key: 'email', label: 'Email', required: true, type: 'email' as const },
  { key: 'city', label: 'City' },
  { key: 'status', label: 'Status', required: true, options: ['draft', 'paid', 'shipped', 'cancelled'] },
  { key: 'amount', label: 'Amount', required: true, type: 'number' as const, aliases: ['total', 'price'] },
  { key: 'placedOn', label: 'Placed on', required: true, type: 'date' as const, aliases: ['date', 'order date'] },
]
const STEPS = ['Choose a file', 'Match the columns', 'Done']
const FILE_ERRORS: Partial<Record<DataFileError['code'], string>> = {
  'unsupported-format': 'This is not a CSV or Excel (.xlsx) file.',
  encrypted: 'This file is protected by a password. Save a copy without one.',
  'too-large': 'This file is too large.',
  unreadable: 'The file changed since you picked it. Pick it again.',
}
interface Result {
  imported: number
  rejected: { row: number; field: string; message: string }[]
}
type Source = { columns: string[]; rows: Record<string, unknown>[] }

/** A component of its own: it comes back for each new file, and listens to the new element each time. */
function FileInput({ onFile }: Readonly<{ onFile: (file: File) => Promise<boolean> }>) {
  const upload = useRef<HTMLElementTagNameMap['c2-upload']>(null)
  useCustomEvent(upload, 'files-selected', ({ detail }) => {
    const file = detail.files[0]
    // A file that cannot be read leaves the list, so another can take its place.
    if (file) void onFile(file).then((read) => read || upload.current?.clear())
  })
  return <c2-upload ref={upload} className="import-upload" aria-label="File to import" accept=".csv,.tsv,.xlsx"></c2-upload>
}

export function ImportOrders({ maxRows }: Readonly<{ maxRows: number }>) {
  const router = useRouter()
  const mapper = useRef<HTMLElementTagNameMap['c2-import-mapper']>(null)
  const [source, setSource] = useState<Source>()
  const [result, setResult] = useState<Result>()
  const [problem, setProblem] = useState<string>()
  const [sending, setSending] = useState(false)

  const read = async (file: File) => {
    setProblem(undefined)
    setResult(undefined)
    try {
      const { columns, rows } = await readDataFile(file, { limits: { rows: maxRows } })
      setSource({ columns: columns.map(({ field }) => field), rows })
      return true
    } catch (error) {
      setProblem((error instanceof DataFileError && FILE_ERRORS[error.code]) || 'This file could not be read.')
      return false
    }
  }
  useElementProperties(mapper, 'c2-import-mapper', { fields: FIELDS, columns: source?.columns ?? [], rows: source?.rows ?? [] }, [source])

  // The list kept for the Back button lacks the imported orders. It is refreshed when this page is left, not under the
  // report: a refresh that fails loads the page again, and the refused rows would be gone.
  const shown = useRef(false)
  const stale = useRef(false)
  useEffect(() => {
    shown.current = true
    return () => {
      shown.current = false
      if (stale.current) router.refresh()
    }
  }, [router])

  const send = async () => {
    const { missing } = mapper.current!.validate()
    if (missing.length) return setProblem('Choose a column for each required field.')
    setProblem(undefined)
    setSending(true)
    try {
      const records = mapper.current!.records().map((record) => ({ ...record, status: record.status?.trim().toLowerCase() }))
      const answer = await sendJson<Result>('/api/orders/import', 'POST', { records })
      if (answer.imported) {
        stale.current = true
        // The page was left before the answer came.
        if (!shown.current) router.refresh()
      }
      setResult(answer)
      setSource(undefined)
    } catch (error) {
      setProblem(messageOf(error))
    } finally {
      setSending(false)
    }
  }

  const rows = new Set(result?.rejected.map(({ row }) => row)).size
  const step = result ? 2 : source ? 1 : 0
  return (
    <>
      <c2-steps className="import-steps" orientation="horizontal" marker="number" aria-label="Import">
        {STEPS.map((label, i) => (
          <c2-step key={label} label={label} status={i < step || step === 2 ? 'success' : i === step ? 'current' : 'pending'}></c2-step>
        ))}
      </c2-steps>
      {problem && <c2-banner variant="error" message={problem} callout role="alert"></c2-banner>}
      {result ? (
        <section className="stack">
          <c2-status-panel
            status={result.imported ? 'success' : 'error'}
            heading={`${result.imported} imported, ${rows} refused`}
            description={rows ? 'Correct the rows below in your file and import it again: those already imported are refused, not doubled.' : ''}
            role="status"
          >
            <c2-button slot="actions" onClick={() => setResult(undefined)}>
              Import another file
            </c2-button>
          </c2-status-panel>
          {rows > 0 && (
            <ul className="panel rejected">
              {result.rejected.slice(0, 100).map(({ row, field, message }) => (
                <li key={`${row}-${field}`}>
                  Row {row + 1}, {FIELDS.find(({ key }) => key === field)?.label ?? 'record'}: {message}
                </li>
              ))}
              {result.rejected.length > 100 && <li>And {result.rejected.length - 100} more.</li>}
            </ul>
          )}
        </section>
      ) : source ? (
        <c2-import-mapper ref={mapper}>
          <c2-button slot="toolbar" className="button-outline" onClick={() => setSource(undefined)}>
            Choose another file
          </c2-button>
          <c2-button slot="toolbar" running={sending || undefined} onClick={() => void send()}>
            Import {source.rows.length} rows
          </c2-button>
        </c2-import-mapper>
      ) : (
        <div className="record">
          <FileInput onFile={read} />
          <aside className="panel" aria-labelledby="columns">
            <h2 id="columns" className="panel__title">
              What the file holds
            </h2>
            <ul className="columns">
              {FIELDS.map(({ key, label, required }) => (
                <li key={key}>
                  {label}
                  <span className="muted">{required ? 'Required' : 'Optional'}</span>
                </li>
              ))}
            </ul>
            <p className="panel__empty muted">One order per row. The columns may have other names: you match them in the next step.</p>
          </aside>
        </div>
      )}
    </>
  )
}
