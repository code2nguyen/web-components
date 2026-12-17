// Server-only. Hash the exact source offered by each file's copy button before customization.
import { createHash } from 'node:crypto'
import type { BlockFile } from './catalog'

export function sourceFile(filename: string, label: string, language: string, contents: string): BlockFile {
  const source = contents.trim()
  const revision = createHash('sha256').update(source).digest('hex')
  return { filename, label, language, source, revision }
}
