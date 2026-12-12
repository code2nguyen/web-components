import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import process from 'node:process'

const project = resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd())
const input = readFileSync(0, 'utf8')

let event
try {
  event = JSON.parse(input)
} catch {
  process.exit(0)
}

const file = event?.tool_input?.file_path
if (typeof file !== 'string' || !file) process.exit(0)
const target = resolve(project, file)
const withinProject = (path) => {
  const offset = relative(project, path)
  return offset === '' || (offset !== '..' && !offset.startsWith(`..${sep}`) && !isAbsolute(offset))
}
if (!withinProject(target)) process.exit(0)

// A user-scoped plugin can be enabled in many projects. Run only where the edited package or an ancestor declares
// the published component package. Agent-tool and theme packages alone do not mean the application uses c2n elements.
let directory = dirname(target)
let usesComponents = false
while (withinProject(directory)) {
  const manifest = join(directory, 'package.json')
  if (existsSync(manifest)) {
    try {
      const pkg = JSON.parse(readFileSync(manifest, 'utf8'))
      const dependencies = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.optionalDependencies, ...pkg.peerDependencies }
      if (Object.hasOwn(dependencies, '@c2n/components')) {
        usesComponents = true
        break
      }
    } catch {
      // An invalid package.json cannot establish that this project uses c2n.
    }
  }
  if (directory === project) break
  directory = dirname(directory)
}
if (!usesComponents) process.exit(0)

// The npm installer writes a project hook. Let it own validation when both installation routes are present.
const settings = join(project, '.claude/settings.json')
if (existsSync(settings)) {
  try {
    const groups = JSON.parse(readFileSync(settings, 'utf8')).hooks?.PostToolUse ?? []
    if (groups.some((group) => group.hooks?.some((hook) => /@c2n\/mcp\b.*\bvalidate --hook\b/.test(hook.command ?? '')))) process.exit(0)
  } catch {
    // Let Claude Code report a malformed settings file; it does not disable this plugin hook.
  }
}

const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
const result = spawnSync('npx', ['-y', `@c2n/mcp@${version}`, 'validate', '--hook'], {
  input,
  stdio: ['pipe', 'inherit', 'inherit'],
  cwd: project,
  timeout: 30_000,
})
if (result.error) {
  console.error(`c2n validate hook: ${result.error.message}`)
  process.exit(1)
}
process.exit(result.status ?? 1)
