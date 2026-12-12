#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, lstatSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const allAgents = ['claude', 'codex', 'antigravity', 'copilot']
const supportedAgents = new Set(allAgents)

// The skill and the MCP server only help once the model decides to use them, and a prompt such as "build the settings
// form" never mentions c2n, so the model reaches for native elements. Each agent's always-loaded instructions file
// (`CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`) is the one place guaranteed to reach the model, so the
// installer merges a short rules block there. The block is replaced in place on every install, and nothing outside
// the markers is touched.
// Kept as every release wrote it: an older installer that a teammate or CI still runs must find the block too.
const instructionsStart = '<!-- c2n:start (managed by `npx c2n-skill install`, edits inside are replaced) -->'
const instructionsEnd = '<!-- c2n:end -->'
const instructionFiles = {
  claude: { file: 'CLAUDE.md', skill: '.claude/skills/c2n-components/SKILL.md' },
  codex: { file: 'AGENTS.md', skill: '.agents/skills/c2n-components/SKILL.md' },
  copilot: { file: '.github/copilot-instructions.md', skill: '.github/skills/c2n-components/SKILL.md' },
}

/**
 * The rules block: the few rules that must hold even in a session that never loads the skill, which has the rest.
 * `mcp`: whether this install configured the c2n MCP server; without it (`--no-mcp`) the rules name the fallbacks the
 * agent does have. `hook`: whether the agent reading this file has the Claude Code validate hook, which checks every
 * file it writes; the other agents are told to run the check before finishing.
 */
function instructionsBlock({ skill, mcp, hook, checkCommand }) {
  // In a workspace the manifest is in the application package's node_modules, not the root's.
  const manifest =
    "`node_modules/@c2n/components/custom-elements.json` of the package that depends on `@c2n/components` (under Yarn Plug'n'Play, which has no `node_modules`, load `@c2n/components/custom-elements.json` with `yarn node` from that package)"
  const catalog = "the skill's `references/component-catalog.md`"
  // The MCP wording keeps the fallback: a server that cannot start (a proxy) leaves the agent without the tools.
  const find = mcp ? `Find the right one with the c2n MCP tool \`search_components\` (without it, in ${catalog}).` : `Find the right one in ${catalog}.`
  const api = mcp ? `read it with the c2n MCP tool \`get_component\` (without it, from ${manifest}).` : `read it from ${manifest}.`
  const ignore = 'and mark a deliberate native element with a `c2n-ignore` comment.'
  const check = hook
    ? `The c2n hook checks each markup, script or stylesheet file you write with Write, Edit or MultiEdit: fix what it reports, ${ignore} Check a file written another way (a shell command, a generator) with ${mcp ? 'the c2n MCP tool `validate_markup` or ' : ''}${checkCommand}.`
    : mcp
      ? `Before finishing, check the files you wrote with the c2n MCP tool \`validate_markup\` (or ${checkCommand}), fix what it reports, ${ignore}`
      : `Before finishing, run ${checkCommand} on the files you wrote, fix what it reports, ${ignore}`
  return `${instructionsStart}

## UI: use the c2n components (\`c2-*\`)

Refresh this block and the c2n skills with the project's installed \`@c2n/skill\`, through its package manager (\`npx @c2n/skill install\`, \`pnpm exec c2n-skill install\`, \`yarn c2n-skill install\`, \`bun run c2n-skill install\`), never the unscoped \`npx c2n-skill\` the marker above names (an older installer looks for that marker).

- For any UI work, even when the task does not mention c2n, use a \`c2-*\` element instead of a native control (\`<button>\`, \`<input>\`, \`<select>\`, \`<textarea>\`, \`<dialog>\`, \`<details>\`, \`<progress>\`) or a hand-rolled widget. ${find} Write plain HTML only when nothing fits, and say so.
- Before writing UI, follow the \`c2n-components\` skill (${skill}); to move the app to a newer c2n version, the \`c2n-upgrade\` skill beside it.
- Never write a \`c2-*\` tag, attribute, slot, event or \`--c2-*\` variable from memory: ${api}
- ${check}
- Before writing a \`c2n-workaround\` comment or reporting a c2n bug, reproduce it against the real element (a test or the page): reading the built code is not a reproduction. The skill says how to report.

${instructionsEnd}`
}

/** A start with no end after it: appending would make the next install replace everything from there to the new end. */
function checkInstructions(file) {
  const current = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const start = current.indexOf(instructionsStart)
  if (start >= 0 && current.indexOf(instructionsEnd, start) < 0)
    throw new Error(`${file} has a c2n rules block with no ${instructionsEnd} line: put it back after the block, or remove the block.`)
}

/**
 * Whether `CLAUDE.md` imports `AGENTS.md` (an `@AGENTS.md` line, the usual way a project shares one guidance file
 * between Claude Code and Codex): Claude Code then reads the rules from `AGENTS.md`, and a second copy in `CLAUDE.md`
 * would reach it twice.
 */
function claudeImportsAgents(root) {
  const file = join(root, 'CLAUDE.md')
  if (!existsSync(file)) return false
  // Claude Code follows an `@AGENTS.md` anywhere in the text. Not in code (a fenced or indented block, a code span) or
  // an HTML comment, which are examples and notes: taking one of those for an import would move the rules out of the
  // one file Claude Code reads. A fence closes only on its own character, at least as long.
  let fence
  let comment = false
  for (const line of readFileSync(file, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)) {
    // A fence can follow blockquote and list markers (`> ```md`, `- ````); a backtick fence's info string holds no
    // backtick (CommonMark): ```ts``` is a code span.
    const content = line.replace(/^(?:\s*(?:>|[-*+]|\d{1,9}[.)])(?=\s|$))*\s*/, '')
    const marker = comment ? undefined : /^(`{3,}(?=[^`]*$)|~{3,})/.exec(content)?.[1]
    if (fence) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && !content.slice(marker.length).trim()) fence = undefined
      continue
    }
    if (marker) {
      fence = marker
      continue
    }
    // The line's text outside comments and code spans; a comment opened on a skipped line is followed too.
    const skipped = !comment && (/^( {4}|\t)/.test(line) || /^\s*>/.test(line))
    let visible = ''
    for (const part of line.replace(/(`+)[\s\S]*?\1/g, ' ').split(/(<!--|-->)/)) {
      if (part === '<!--') comment = true
      else if (part === '-->') comment = false
      else if (!comment) visible += part
    }
    // Indented code, and a quote: an import missed there only leaves the rules in both files.
    if (skipped) continue
    // Only whitespace after it: Claude Code reads the path up to the next space, so `@AGENTS.md.` names another file.
    if (/(^|\s)@(\.\/)?AGENTS\.md(?=\s|$)/.test(visible)) return true
  }
  return false
}

/** Whether an install configured the c2n MCP server for `agent` (Claude Code or Codex). */
function hasC2nServer(root, agent) {
  try {
    if (agent === 'claude') return Boolean(JSON.parse(readFileSync(join(root, '.mcp.json'), 'utf8')).mcpServers?.c2n)
    return readFileSync(join(root, '.codex/config.toml'), 'utf8')
      .split(/\r?\n/)
      .some((line) => line.trim() === '[mcp_servers.c2n]')
  } catch {
    return false
  }
}

/** Whether the two paths are one file: a link from one to the other (even before its target exists), or a hard link. */
function sameFile(a, b) {
  for (const [link, target] of [
    [a, b],
    [b, a],
  ]) {
    try {
      if (lstatSync(link).isSymbolicLink() && realpathOrSelf(resolve(dirname(link), readlinkSync(link))) === realpathOrSelf(target)) return true
    } catch {
      // Not there, or not a link.
    }
  }
  if (!existsSync(a) || !existsSync(b)) return false
  const [first, second] = [statSync(a), statSync(b)]
  // Some file systems (network mounts, FAT) report no inode, or the same one for every file: a hard link has two names.
  return first.nlink > 1 && first.ino !== 0 && first.dev === second.dev && first.ino === second.ino
}

function realpathOrSelf(path) {
  return existsSync(path) ? realpathSync(path) : resolve(path)
}

/** Takes the rules block out of `file`, with the blank line that separated it from the text before it. */
function removeInstructions(file) {
  if (!existsSync(file)) return false
  const current = readFileSync(file, 'utf8')
  const start = current.indexOf(instructionsStart)
  if (start < 0) return false
  const end = current.indexOf(instructionsEnd, start) + instructionsEnd.length
  const eol = current.includes('\r\n') ? '\r\n' : '\n'
  const before = current.slice(0, start).trimEnd()
  const after = current.slice(end).replace(/^\r?\n/, '')
  writeText(file, before && after.trim() ? `${before}${eol}${eol}${after.trimStart()}` : `${before}${after.trim() ? after.trimStart() : before ? eol : ''}`)
  return true
}

function mergeInstructions(file, block) {
  checkInstructions(file)
  const current = existsSync(file) ? readFileSync(file, 'utf8') : ''
  const start = current.indexOf(instructionsStart)
  const end = start >= 0 ? current.indexOf(instructionsEnd, start) : -1
  const next =
    start >= 0 && end > start
      ? current.slice(0, start) + block + current.slice(end + instructionsEnd.length)
      : `${current.trimEnd()}${current.trim() ? '\n\n' : ''}${block}\n`
  writeText(file, next)
}

/**
 * Whether `next` says what the file already says once a formatter's restyling is ignored: for the rules block's
 * Markdown and Codex's TOML, a run of whitespace (line endings included) and the spaces beside TOML's punctuation.
 */
function sameText(file, current, next) {
  const toml = /\.toml$/i.test(file)
  // TOML: the spaces beside `[`, `]`, `,` and `=`, outside a quoted string (`"…"`, `'…'`), which is kept as written.
  const tidyToml = (line) =>
    line
      .split(/("(?:[^"\\]|\\.)*"|'[^']*')/)
      .map((part, at) => (at % 2 ? part : part.replace(/[ \t]+/g, ' ').replace(/ ?([[\],=]) ?/g, '$1')))
      .join('')
      .trim()
  // Markdown: runs of spaces after the indentation, which stays (it nests a list item), and trailing spaces.
  const tidyMarkdown = (line) => line.replace(/(\S)[ \t]+/g, '$1 ').trimEnd()
  // Line by line: a line break that makes a list or a section is part of what the text says.
  const form = (text) =>
    text
      .split(/\r?\n/)
      .map(toml ? tidyToml : tidyMarkdown)
      .filter(Boolean)
      .join('\n')
  return form(current) === form(next)
}

/**
 * Writes `text` unless the file already says the same once formatting is ignored: an app whose formatter restyles
 * these files (Prettier on commit) does not see them modified after every install.
 */
function writeText(file, text) {
  if (existsSync(file) && sameText(file, readFileSync(file, 'utf8'), text)) return
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

/** A JSON string, number, boolean or null. */
const jsonScalar = String.raw`(?:"(?:[^"\\]|\\.)*"|-?\d[\d.eE+-]*|true|false|null)`
/** An array of scalars as `JSON.stringify(…, null, 2)` expands it, one item per line. */
const expandedArray = new RegExp(String.raw`^( *)("(?:[^"\\]|\\.)*": )?\[\n((?: *${jsonScalar},?\n)+) *\](,?)`, 'gm')

/** JSON as Prettier writes it: two-space indent, an array of plain values on one line when it fits in 80 columns. */
function formatJson(value) {
  return (
    JSON.stringify(value, null, 2).replace(expandedArray, (whole, indent, key = '', items, comma) => {
      const inline = `${indent}${key}[${items
        .trimEnd()
        .split('\n')
        .map((item) => item.trim().replace(/,$/, ''))
        .join(', ')}]${comma}`
      // The comma counts, as it does for Prettier.
      return inline.length <= 80 ? inline : whole
    }) + '\n'
  )
}

/** A value as JSON with every object's keys sorted, so two values compare equal whatever their key order. */
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(',')}}`
  return JSON.stringify(value)
}

/** Writes JSON unless the file already holds the same value, however it is formatted or its keys are ordered. */
function writeJson(file, value) {
  if (existsSync(file)) {
    if (canonicalJson(JSON.parse(readFileSync(file, 'utf8'))) === canonicalJson(value)) return
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, formatJson(value))
}

/**
 * Claude Code runs a `PostToolUse` hook after every file the agent writes; exit code 2 hands its stderr back to the
 * agent. `c2n-mcp validate --hook` uses that to report native controls and unknown c2 APIs in the file just written,
 * so the agent fixes them in the same turn instead of waiting to be asked. Earlier c2n entries are replaced.
 */
function mergeClaudeHook(file, command) {
  if (!command && !existsSync(file)) return false
  mkdirSync(dirname(file), { recursive: true })
  const value = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const hooks = (value.hooks ??= {})
  const before = JSON.stringify(hooks.PostToolUse ?? [])
  const entries = (hooks.PostToolUse ?? [])
    .map((entry) => ({ ...entry, hooks: (entry.hooks ?? []).filter((hook) => !isC2nHook(hook)) }))
    .filter((entry) => entry.hooks.length > 0)
  if (command) entries.push({ matcher: 'Write|Edit|MultiEdit', hooks: [{ type: 'command', command, timeout: 30 }] })
  if (!command && JSON.stringify(entries) === before) return false
  if (entries.length) hooks.PostToolUse = entries
  else delete hooks.PostToolUse
  if (Object.keys(hooks).length === 0) delete value.hooks
  writeJson(file, value)
  return true
}

/** The hook this installer writes, whichever way it starts the server. */
function isC2nHook(hook) {
  return /@c2n\/mcp\b.*\bvalidate --hook\b/.test(String(hook.command ?? ''))
}

function copyDirectory(source, destination) {
  mkdirSync(destination, { recursive: true })
  for (const name of readdirSync(source)) {
    const from = join(source, name)
    const to = join(destination, name)
    if (statSync(from).isDirectory()) copyDirectory(from, to)
    else copyFileSync(from, to)
  }
}

/**
 * The stamp an install leaves in each skill folder: a hash of the files it copied. While the package ships the same
 * files, none is missing and each still says what was shipped, a later install copies nothing, so an app whose
 * formatter restyled them (Prettier on commit, quotes in the YAML, code in the Markdown fences) does not see them
 * modified after every install.
 */
const skillStamp = '.c2n-skill'

/** Every file under `directory` but the stamp, as `/`-separated paths relative to it (the same on every OS), sorted. */
function filesIn(directory, prefix = '') {
  return readdirSync(join(directory, prefix))
    .flatMap((name) => {
      const path = prefix ? `${prefix}/${name}` : name
      if (statSync(join(directory, path)).isDirectory()) return filesIn(directory, path)
      return path === skillStamp ? [] : [path]
    })
    .sort()
}

function skillHash(source) {
  const hash = createHash('sha256')
  for (const file of filesIn(source))
    hash
      .update(`${file}\0`)
      .update(readFileSync(join(source, file)))
      .update('\0')
  return hash.digest('hex')
}

/**
 * What a file says once a formatter's restyling is ignored: what Prettier changes in Markdown, YAML and the code in
 * fences (spacing, line breaks, quote style, semicolons, trailing commas, parentheses around an arrow's parameter, the
 * emphasis marker, a table rule's dashes, the case of a hex colour) is taken out; every other character counts, so
 * another release's file (an older installer run since) says something else. Accepted limit: one that differs from the
 * shipped file only in those characters is kept.
 */
function wording(file) {
  return readFileSync(file, 'utf8')
    .toLowerCase()
    .replace(/\s+|[;,()]/g, '')
    .replace(/['`]/g, '"')
    .replaceAll('*', '_')
    .replace(/-{3,}/g, '---')
}

function installSkill(source, destination) {
  // A folder that is the package's own (a symlink to it) is already what it ships.
  if (existsSync(destination) && realpathSync(destination) === realpathSync(source)) return
  const hash = skillHash(source)
  const shipped = filesIn(source)
  const stamp = join(destination, skillStamp)
  // The stamp: the hash, then every file that install copied.
  // Read line by line whatever the line endings (a Windows checkout may write CRLF).
  const [stampedHash, ...copied] = existsSync(stamp) ? readFileSync(stamp, 'utf8').trim().split(/\r?\n/) : []
  const current =
    stampedHash === hash && shipped.every((file) => existsSync(join(destination, file)) && wording(join(destination, file)) === wording(join(source, file)))
  if (current) return
  // A file an earlier install copied that this release no longer ships would keep telling the agent what is no longer
  // true. Only those go: a file the app put in the folder stays.
  // The stamp is a file in the app's repository: only a plain path inside the folder is taken from it.
  const inside = (file) => file !== '' && !isAbsolute(file) && !file.split(/[\\/]/).some((part) => part === '..' || part === '.' || part === '')
  // Nor through a symlinked folder inside it: the file's real folder must be the skill folder or one under it.
  const within = (file) => {
    const root = realpathSync(destination)
    const folder = realpathSync(dirname(join(destination, file)))
    return folder === root || folder.startsWith(root + sep)
  }
  for (const file of copied)
    if (inside(file) && !shipped.includes(file) && existsSync(join(destination, file)) && lstatSync(join(destination, file)).isFile() && within(file))
      rmSync(join(destination, file))
  copyDirectory(source, destination)
  writeFileSync(stamp, `${[hash, ...shipped].join('\n')}\n`)
}

/** Every skill the package ships: `c2n-components` (build with c2n) and `c2n-upgrade` (move an app to a newer c2n). */
const skillNames = readdirSync(join(packageRoot, 'skills')).filter((name) => existsSync(join(packageRoot, 'skills', name, 'SKILL.md')))

/** Copies every skill into every location, after checking them all: a refusal leaves the project as it was. */
function installSkills(projectRoot, locations) {
  const targets = locations.flatMap((location) => skillNames.map((name) => ({ name, destination: join(projectRoot, location, name) })))
  for (const { name, destination } of targets) {
    const existingSkill = join(destination, 'SKILL.md')
    if (existsSync(existingSkill) && !new RegExp(`^name:\\s*${name}\\s*$`, 'm').test(readFileSync(existingSkill, 'utf8'))) {
      throw new Error(`Refusing to replace a different skill at ${destination}`)
    }
  }
  for (const { name, destination } of targets) installSkill(join(packageRoot, 'skills', name), destination)
  return targets.map(({ destination }) => destination)
}

function mergeJsonServer(file, server, key = 'mcpServers') {
  mkdirSync(dirname(file), { recursive: true })
  const value = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  value[key] = { ...(value[key] ?? {}), c2n: server }
  writeJson(file, value)
}

function mergeCodexServer(file, command) {
  mkdirSync(dirname(file), { recursive: true })
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/) : []
  const start = lines.findIndex((line) => line.trim() === '[mcp_servers.c2n]')
  if (start >= 0) {
    let end = start + 1
    while (end < lines.length && !/^\s*\[\[?[^\]]+\]\]?\s*$/.test(lines[end])) end += 1
    lines.splice(start, end - start)
  }
  const current = lines.join('\n').trimEnd()
  const section = `[mcp_servers.c2n]\ncommand = ${JSON.stringify(command.command)}\nargs = [${command.args.map((arg) => JSON.stringify(arg)).join(', ')}]`
  writeText(file, `${current}${current ? '\n\n' : ''}${section}\n`)
}

/**
 * `npx -y @c2n/mcp@<version>` downloads the server every time the agent starts it, which fails silently behind a
 * proxy the agent's environment does not know about. A project that installed `@c2n/mcp` itself runs that copy
 * instead: no network at startup, and the registry matches the installed components.
 */
const localServer = 'node_modules/@c2n/mcp/dist/cli.js'

const lockfiles = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
  ['package-lock.json', 'npm'],
]
const addDev = { npm: 'npm i -D', pnpm: 'pnpm add -D', yarn: 'yarn add -D', bun: 'bun add -d' }

/** Whether the `package.json` in `directory` declares workspaces: the root of an npm, Yarn or Bun workspace. */
function declaresWorkspaces(directory) {
  try {
    return Boolean(JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8')).workspaces)
  } catch {
    return false
  }
}

/**
 * The project's package manager and whether it runs Yarn Plug'n'Play (no `node_modules`): the nearest `packageManager`
 * field, else lockfile, at or above the project, since a workspace package has its lockfile at the workspace root.
 * The walk stops at the folder holding a lockfile (where Yarn also writes `.pnp.cjs`), a workspace's root or the
 * repository's `.git`, so a stray lockfile further up says nothing. npm when nothing says otherwise.
 */
function packageManagerOf(projectRoot) {
  let manager
  let version
  let pnp = false
  let yarnrc = false
  for (let directory = resolve(projectRoot); ; directory = dirname(directory)) {
    const manifest = join(directory, 'package.json')
    if (!manager && existsSync(manifest)) {
      try {
        ;[, manager, version] = /^(npm|pnpm|yarn|bun)@(\d+)?/.exec(JSON.parse(readFileSync(manifest, 'utf8')).packageManager ?? '') ?? []
      } catch {
        // A package.json that does not parse says nothing about the package manager.
      }
    }
    const lockfile = lockfiles.find(([file]) => existsSync(join(directory, file)))?.[1]
    manager ??= lockfile
    pnp ||= existsSync(join(directory, '.pnp.cjs')) || existsSync(join(directory, '.pnp.js'))
    // Yarn 2 and later read .yarnrc.yml and write a `__metadata` header into yarn.lock; Yarn 1 does neither.
    yarnrc ||= existsSync(join(directory, '.yarnrc.yml')) || (lockfile === 'yarn' && /^__metadata:/m.test(readFileSync(join(directory, 'yarn.lock'), 'utf8')))
    const pnpmWorkspace = existsSync(join(directory, 'pnpm-workspace.yaml'))
    manager ??= pnpmWorkspace ? 'pnpm' : undefined
    const top = pnpmWorkspace || declaresWorkspaces(directory)
    if (lockfile || top || existsSync(join(directory, '.git')) || dirname(directory) === directory) break
  }
  // Yarn 1 (classic): a `yarn@1` packageManager, or no `.yarnrc.yml`, which every later Yarn reads.
  const classic = manager === 'yarn' && (version ? version === '1' : !yarnrc)
  return { manager: manager ?? 'npm', pnp: manager === 'yarn' && pnp, classic }
}

export function installProject({ projectRoot = process.cwd(), agents = allAgents, includeMcp = true, includeHook = true, mcp = 'auto' } = {}) {
  const selected = [...new Set(agents)]
  for (const agent of selected) {
    if (!supportedAgents.has(agent)) throw new Error(`Unknown agent "${agent}". Use ${allAgents.join(', ')}, or all.`)
  }
  if (!['auto', 'local', 'npx'].includes(mcp)) throw new Error(`Unknown --mcp "${mcp}". Use auto, local or npx.`)

  const root = resolve(projectRoot)
  const packageJson = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'))
  const local = mcp === 'local' || (mcp === 'auto' && existsSync(join(root, localServer)))
  if (local && (includeMcp || includeHook) && !existsSync(join(root, localServer))) {
    const { manager, pnp, classic } = packageManagerOf(root)
    if (pnp) {
      throw new Error(
        `--mcp local needs @c2n/mcp in node_modules, which Yarn Plug'n'Play does not create: set nodeLinker: node-modules in .yarnrc.yml and run yarn install, or use --mcp npx`,
      )
    }
    // At a workspace's root, pnpm (whose workspace is pnpm-workspace.yaml) refuses `add` without -w, and Yarn 1
    // without -W; later Yarns add to the root as they are and have no -W.
    const add =
      manager === 'pnpm' && existsSync(join(root, 'pnpm-workspace.yaml'))
        ? 'pnpm add -Dw'
        : manager === 'yarn' && classic && declaresWorkspaces(root)
          ? 'yarn add -D -W'
          : addDev[manager]
    throw new Error(`--mcp local needs @c2n/mcp in the project: ${add} @c2n/mcp@${packageJson.version}`)
  }
  const command = local ? { command: 'node', args: [localServer] } : { command: 'npx', args: ['-y', `@c2n/mcp@${packageJson.version}`] }
  const server = { type: 'stdio', ...command }
  const installedSkills = new Set()

  const locations = [
    selected.includes('claude') && '.claude/skills',
    (selected.includes('codex') || selected.includes('antigravity')) && '.agents/skills',
    selected.includes('copilot') && '.github/skills',
  ].filter(Boolean)
  // Every rules file checked before anything is written: a refusal leaves the project as it was.
  // One file read by both agents: CLAUDE.md imports AGENTS.md, or one is a link to the other.
  const linked = sameFile(join(root, instructionFiles.claude.file), join(root, instructionFiles.codex.file))
  const shared = (selected.includes('claude') || selected.includes('codex')) && (linked || claudeImportsAgents(root))
  const rulesFiles = selected.filter((agent) => instructionFiles[agent]).map((agent) => instructionFiles[agent].file)
  if (shared) rulesFiles.push(instructionFiles.claude.file, instructionFiles.codex.file)
  for (const file of new Set(rulesFiles)) checkInstructions(join(root, file))
  for (const destination of installSkills(root, locations)) installedSkills.add(destination)

  const configs = []
  if (includeMcp && selected.includes('claude')) {
    const file = join(root, '.mcp.json')
    mergeJsonServer(file, server)
    configs.push(file)
  }
  if (includeMcp && selected.includes('codex')) {
    const file = join(root, '.codex/config.toml')
    mergeCodexServer(file, command)
    configs.push(file)
  }
  if (includeMcp && selected.includes('antigravity')) {
    const file = join(root, '.agents/mcp_config.json')
    mergeJsonServer(file, command)
    configs.push(file)
  }
  if (includeMcp && selected.includes('copilot')) {
    const file = join(root, '.vscode/mcp.json')
    // VS Code does not promise the workspace as the server's working directory; its variable pins the local path.
    const args = local ? [`\${workspaceFolder}/${localServer}`] : server.args
    mergeJsonServer(file, { ...server, args }, 'servers')
    configs.push(file)
  }
  const hooks = []
  if (selected.includes('claude')) {
    // --no-hook also takes out a hook an earlier install added.
    const file = join(root, '.claude/settings.json')
    const validate = local ? `node "$CLAUDE_PROJECT_DIR/${localServer}"` : `npx -y @c2n/mcp@${packageJson.version}`
    if (mergeClaudeHook(file, includeHook ? `${validate} validate --hook` : undefined) && includeHook) hooks.push(file)
  }
  // The command-line check the rules fall back on: the project's own copy when it has one (behind a proxy, npx
  // cannot download), else the version the MCP configuration pins.
  const checkCommand =
    local && existsSync(join(root, localServer))
      ? `\`node ${localServer} validate <files or folders>\``
      : `\`npx -y @c2n/mcp@${packageJson.version} validate <files or folders>\``
  const instructions = []
  const removedInstructions = []
  for (const agent of selected) {
    const target = instructionFiles[agent]
    if (!target || (shared && (agent === 'claude' || agent === 'codex'))) continue
    const file = join(root, target.file)
    mergeInstructions(file, instructionsBlock({ skill: `\`${target.skill}\``, mcp: includeMcp, hook: agent === 'claude' && includeHook, checkCommand }))
    instructions.push(file)
  }
  if (shared) {
    // CLAUDE.md imports (or links to) AGENTS.md: one block there serves both agents, so it says nothing that holds for
    // one of them only. It names every c2n skill folder there is, asks for the check before finishing (Codex has no
    // hook), and names the MCP tools, with their fallbacks, when any agent has the server. A block an earlier install
    // wrote in CLAUDE.md goes.
    if (!linked && removeInstructions(join(root, instructionFiles.claude.file))) removedInstructions.push(join(root, instructionFiles.claude.file))
    const skill = ['claude', 'codex']
      .filter((agent) => selected.includes(agent) || existsSync(join(root, instructionFiles[agent].skill)))
      .map((agent) => `\`${instructionFiles[agent].skill}\``)
      .join(' or ')
    const mcp = includeMcp || hasC2nServer(root, 'claude') || hasC2nServer(root, 'codex')
    const file = join(root, instructionFiles.codex.file)
    mergeInstructions(file, instructionsBlock({ skill, mcp, hook: false, checkCommand }))
    instructions.push(file)
  }

  return { agents: selected, skills: [...installedSkills], configs, hooks, instructions, removedInstructions, mcp: local ? 'local' : 'npx' }
}

function usage() {
  return `Install the c2n skill and MCP server into a project.\n\nUsage:\n  npx @c2n/skill install [--agent all|claude|codex|antigravity|copilot] [--project <path>] [--mcp auto|local|npx] [--no-mcp] [--no-hook]\n\nThe default is --agent all --project . --mcp auto.\n--mcp local runs the project's own node_modules/@c2n/mcp (no download when the agent starts it, which is what works\nbehind a proxy); npx fetches @c2n/mcp on start; auto picks local when @c2n/mcp is installed in the project.\n--no-hook leaves out (or removes) the Claude Code hook that checks every file the agent writes with \`c2n-mcp validate\`.`
}

export function run(argv = process.argv.slice(2)) {
  const args = [...argv]
  if (args[0] === 'install') args.shift()
  if (args.includes('--help') || args.includes('-h')) {
    console.log(usage())
    return
  }

  let projectRoot = process.cwd()
  let agents = allAgents
  let includeMcp = true
  let includeHook = true
  let mcp = 'auto'
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]
    if (argument === '--no-mcp') includeMcp = false
    else if (argument === '--no-hook') includeHook = false
    else if (argument === '--project') projectRoot = args[++index]
    else if (argument.startsWith('--project=')) projectRoot = argument.slice('--project='.length)
    else if (argument === '--mcp') mcp = args[++index] ?? ''
    else if (argument.startsWith('--mcp=')) mcp = argument.slice('--mcp='.length)
    else if (argument === '--agent') agents = (args[++index] ?? '').split(',')
    else if (argument.startsWith('--agent=')) agents = argument.slice('--agent='.length).split(',')
    else throw new Error(`Unknown argument "${argument}".\n\n${usage()}`)
  }
  if (!projectRoot) throw new Error('--project requires a path')
  if (agents.includes('all')) agents = allAgents

  const result = installProject({ projectRoot, agents, includeMcp, includeHook, mcp })
  console.log(`Installed c2n for ${result.agents.join(', ')} in ${resolve(projectRoot)}`)
  for (const skill of result.skills) console.log(`  skill: ${skill}`)
  for (const config of result.configs) console.log(`  MCP:   ${config} (${result.mcp === 'local' ? 'runs node_modules/@c2n/mcp' : 'npx -y @c2n/mcp'})`)
  for (const file of result.hooks) console.log(`  hook:  ${file} (c2n-mcp validate after each edit)`)
  for (const file of result.instructions) console.log(`  rules: ${file}`)
  for (const file of result.removedInstructions) console.log(`  rules: ${file} (block removed: it imports AGENTS.md, which holds the rules)`)
  console.log('Restart the selected agent so it discovers the skill and MCP server.')
}

// Run as the `c2n-skill` command, not when imported (`@c2n/skill/install`, where `process.argv[1]` may be anything).
if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    run()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
