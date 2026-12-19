import { readFileSync } from 'node:fs'
import { matchesGlob, relative, resolve } from 'node:path'
import { format } from 'oxfmt'
import { workspaceRoot } from './workspace.js'

const config = JSON.parse(readFileSync(new URL('../../../.oxfmtrc.json', import.meta.url), 'utf8'))

/** Formats generated content with the same options as the repository's Oxfmt CLI. */
export async function formatFile(filePath, source) {
  const options = { ...config }
  const path = relative(workspaceRoot, resolve(filePath))
  const matchesFile = ({ files, excludeFiles = [] }) =>
    files.some((pattern) => matchesGlob(path, pattern)) && !excludeFiles.some((pattern) => matchesGlob(path, pattern))
  for (const override of config.overrides ?? []) {
    if (matchesFile(override)) Object.assign(options, override.options)
  }
  // The formatter API infers its parser from the filename. Apply CLI language associations before calling it.
  const association = config.associations?.findLast(matchesFile)
  const extensions = { javascript: 'js', typescript: 'ts', markdown: 'md', handlebars: 'hbs', 'angular-html': 'component.html' }
  const formatPath = association ? `${filePath}.${extensions[association.language] ?? association.language}` : filePath
  const { code, errors } = await format(formatPath, source, options)
  if (errors.length) throw new Error(`Oxfmt could not format ${filePath}:\n${errors.map((error) => error.message).join('\n')}`)
  return code
}
