/**
 * `c2n-mcp changes --from <version>`: `get_changes` from the command line. An agent upgrading an app runs the new
 * version's command (`npx -y @c2n/mcp@<new> changes --from <old>`), which knows releases its running server may not.
 */
import { changesAnswer } from './changes.ts'
import { loadRegistry } from './registry.ts'

export const CHANGES_USAGE = `Usage: c2n-mcp changes --from <version> [--to <version>] [--tags c2-table,c2-select] [--format json|text|markdown]

Lists what changed in c2n after --from, up to --to (default: this package's version): breaking changes with their
migration notes, fixes and features. --tags keeps the changes to those components (by tag, id or package).`

export function runChanges(args: string[]): number {
  const options: Record<string, string> = {}
  for (let at = 0; at < args.length; at++) {
    const arg = args[at]
    if (arg === '--help' || arg === '-h') {
      console.log(CHANGES_USAGE)
      return 0
    }
    // `--from=1.0.30`: the value is everything after the first `=`.
    const equals = arg.indexOf('=')
    const name = equals < 0 ? arg : arg.slice(0, equals)
    const inline = equals < 0 ? undefined : arg.slice(equals + 1)
    if (!['--from', '--to', '--tags', '--format'].includes(name)) {
      console.error(`Unknown option ${arg}\n\n${CHANGES_USAGE}`)
      return 2
    }
    // The next token is the value, unless it is another option (`--from --to 1.0.5`).
    const value = inline ?? (args[at + 1]?.startsWith('--') ? undefined : args[++at])
    if (value === undefined) {
      console.error(`${name} needs a value\n\n${CHANGES_USAGE}`)
      return 2
    }
    options[name.slice(2)] = value
  }
  // `text` (the default) prints the notes as written; `markdown` escapes `<` for a Markdown renderer, as the MCP tool's answer does.
  if (options.format && !['json', 'text', 'markdown'].includes(options.format)) {
    console.error(`--format must be json, text or markdown\n\n${CHANGES_USAGE}`)
    return 2
  }
  if (!options.from) {
    console.error(`--from is required\n\n${CHANGES_USAGE}`)
    return 2
  }
  const tags = options.tags
    ? options.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
    : undefined
  const answer = changesAnswer(loadRegistry(), { from: options.from, to: options.to, tags, format: options.format ?? 'text' })
  if (!answer.result) {
    // Already on the newest version this package knows: an answer, not an error.
    const json = options.format === 'json'
    if (answer.upToDate) {
      console.log(json ? JSON.stringify({ upToDate: true, message: answer.text }, null, 2) : answer.text)
      return 0
    }
    console.error(json ? JSON.stringify({ error: answer.text }, null, 2) : answer.text)
    return 2
  }
  console.log(options.format === 'json' ? JSON.stringify(answer.result, null, 2) : answer.text)
  return 0
}
