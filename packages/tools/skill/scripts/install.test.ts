import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { installProject } from '../bin/install.js'

/** Every file under `directory`, relative to it. */
function listFiles(directory: string, prefix = ''): string[] {
  return readdirSync(join(directory, prefix), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? listFiles(directory, join(prefix, entry.name)) : [join(prefix, entry.name)],
  )
}

const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version

test('installs and updates every project-scoped agent configuration', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    writeFileSync(join(projectRoot, '.mcp.json'), '{"mcpServers":{"existing":{"command":"existing"}}}\n')
    mkdirSync(join(projectRoot, '.codex'), { recursive: true })
    writeFileSync(join(projectRoot, '.codex/config.toml'), 'model = "test"\n\n[mcp_servers.c2n]\ncommand = "old"\n\n[[skills.config]]\npath = "keep"\n')
    const first = installProject({ projectRoot })
    const second = installProject({ projectRoot })

    assert.equal(first.skills.length, 6)
    assert.deepEqual(second.agents, ['claude', 'codex', 'antigravity', 'copilot'])
    assert.equal(second.mcp, 'npx')
    assert.match(readFileSync(join(projectRoot, '.claude/skills/c2n-components/SKILL.md'), 'utf8'), /^name: c2n-components$/m)
    assert.match(readFileSync(join(projectRoot, '.agents/skills/c2n-components/SKILL.md'), 'utf8'), /^name: c2n-components$/m)
    assert.equal(existsSync(join(projectRoot, '.agents/skills/c2n-components/references/component-catalog.md')), true)
    assert.match(readFileSync(join(projectRoot, '.claude/skills/c2n-upgrade/SKILL.md'), 'utf8'), /^name: c2n-upgrade$/m)
    assert.match(readFileSync(join(projectRoot, '.github/skills/c2n-upgrade/SKILL.md'), 'utf8'), /^name: c2n-upgrade$/m)
    assert.equal(existsSync(join(projectRoot, '.agents/skills/c2n-components/references/components-cheatsheet.md')), false)

    const claude = JSON.parse(readFileSync(join(projectRoot, '.mcp.json'), 'utf8'))
    assert.equal(claude.mcpServers.existing.command, 'existing')
    assert.deepEqual(claude.mcpServers.c2n.args, ['-y', `@c2n/mcp@${version}`])

    const antigravity = JSON.parse(readFileSync(join(projectRoot, '.agents/mcp_config.json'), 'utf8'))
    assert.equal(antigravity.mcpServers.c2n.command, 'npx')
    assert.equal(antigravity.mcpServers.c2n.type, undefined)

    const codex = readFileSync(join(projectRoot, '.codex/config.toml'), 'utf8')
    assert.equal(codex.match(/\[mcp_servers\.c2n\]/g)?.length, 1)
    assert.match(codex, new RegExp(`@c2n/mcp@${version.replaceAll('.', '\\.')}`))
    assert.match(codex, /\[\[skills\.config\]\]\npath = "keep"/)

    assert.match(readFileSync(join(projectRoot, '.github/skills/c2n-components/SKILL.md'), 'utf8'), /^name: c2n-components$/m)
    const vscode = JSON.parse(readFileSync(join(projectRoot, '.vscode/mcp.json'), 'utf8'))
    assert.deepEqual(vscode.servers.c2n, { type: 'stdio', command: 'npx', args: ['-y', `@c2n/mcp@${version}`] })
    assert.equal(vscode.mcpServers, undefined)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('can install the skill without MCP configuration', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    const result = installProject({ projectRoot, agents: ['codex'], includeMcp: false })
    assert.equal(result.skills.length, 2)
    assert.deepEqual(result.configs, [])
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('merges the Copilot rules block without touching the rest of the file', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    mkdirSync(join(projectRoot, '.github'), { recursive: true })
    mkdirSync(join(projectRoot, '.vscode'), { recursive: true })
    writeFileSync(join(projectRoot, '.github/copilot-instructions.md'), '# Team rules\n\nUse tabs.\n')
    writeFileSync(join(projectRoot, '.vscode/mcp.json'), '{"servers":{"other":{"command":"other"}},"inputs":[]}\n')
    installProject({ projectRoot, agents: ['copilot'] })
    installProject({ projectRoot, agents: ['copilot'] })

    const rules = readFileSync(join(projectRoot, '.github/copilot-instructions.md'), 'utf8')
    assert.match(rules, /^# Team rules\n\nUse tabs\.\n\n<!-- c2n:start/)
    assert.equal(rules.match(/<!-- c2n:start/g)?.length, 1)
    assert.match(rules, /get_component/)
    const vscode = JSON.parse(readFileSync(join(projectRoot, '.vscode/mcp.json'), 'utf8'))
    assert.equal(vscode.servers.other.command, 'other')
    assert.deepEqual(vscode.inputs, [])
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('merges the c2n rules into CLAUDE.md and AGENTS.md, which each agent loads in every session', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    writeFileSync(join(projectRoot, 'CLAUDE.md'), '# Project\n')
    const result = installProject({ projectRoot, agents: ['claude', 'codex', 'antigravity'], includeMcp: false })
    installProject({ projectRoot, agents: ['claude', 'codex'], includeMcp: false })

    assert.deepEqual(result.instructions, [join(projectRoot, 'CLAUDE.md'), join(projectRoot, 'AGENTS.md')])
    const claude = readFileSync(join(projectRoot, 'CLAUDE.md'), 'utf8')
    assert.match(claude, /^# Project\n\n<!-- c2n:start/)
    assert.equal(claude.match(/<!-- c2n:start/g)?.length, 1)
    assert.match(claude, /instead of a native element/)
    assert.match(claude, /\.claude\/skills\/c2n-components\/SKILL\.md/)
    const agents = readFileSync(join(projectRoot, 'AGENTS.md'), 'utf8')
    assert.match(agents, /\.agents\/skills\/c2n-components\/SKILL\.md/)
    assert.equal(agents.match(/<!-- c2n:start/g)?.length, 1)
    // Installed without the MCP server, the rules name the fallbacks instead of tools the agent does not have.
    assert.doesNotMatch(claude, /get_component|validate_markup|search_components/)
    assert.match(claude, /custom-elements\.json/)
    assert.match(claude, /npx -y @c2n\/mcp validate src/)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('adds the Claude Code validate hook once, next to the hooks already there', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    mkdirSync(join(projectRoot, '.claude'), { recursive: true })
    const own = { matcher: 'Bash', hooks: [{ type: 'command', command: 'echo ok' }] }
    writeFileSync(join(projectRoot, '.claude/settings.json'), JSON.stringify({ permissions: { allow: ['Bash(ls)'] }, hooks: { PostToolUse: [own] } }))
    installProject({ projectRoot, agents: ['claude'] })
    const result = installProject({ projectRoot, agents: ['claude'] })

    assert.deepEqual(result.hooks, [join(projectRoot, '.claude/settings.json')])
    const settings = JSON.parse(readFileSync(join(projectRoot, '.claude/settings.json'), 'utf8'))
    assert.deepEqual(settings.permissions, { allow: ['Bash(ls)'] })
    assert.deepEqual(settings.hooks.PostToolUse[0], own)
    assert.equal(settings.hooks.PostToolUse.length, 2)
    assert.deepEqual(settings.hooks.PostToolUse[1], {
      matcher: 'Write|Edit|MultiEdit',
      hooks: [{ type: 'command', command: `npx -y @c2n/mcp@${version} validate --hook`, timeout: 30 }],
    })

    // --no-hook on a project that has the hook removes it and leaves the rest.
    assert.deepEqual(installProject({ projectRoot, agents: ['claude'], includeHook: false }).hooks, [])
    const disabled = JSON.parse(readFileSync(join(projectRoot, '.claude/settings.json'), 'utf8'))
    assert.deepEqual(disabled.hooks.PostToolUse, [own])
    assert.deepEqual(disabled.permissions, { allow: ['Bash(ls)'] })

    // When the c2n hook was the only one, --no-hook takes the emptied `hooks` key out too.
    writeFileSync(join(projectRoot, '.claude/settings.json'), JSON.stringify({ permissions: { allow: ['Bash(ls)'] } }))
    installProject({ projectRoot, agents: ['claude'] })
    assert.equal(JSON.parse(readFileSync(join(projectRoot, '.claude/settings.json'), 'utf8')).hooks.PostToolUse.length, 1)
    installProject({ projectRoot, agents: ['claude'], includeHook: false })
    assert.deepEqual(JSON.parse(readFileSync(join(projectRoot, '.claude/settings.json'), 'utf8')), { permissions: { allow: ['Bash(ls)'] } })

    rmSync(join(projectRoot, '.claude/settings.json'))
    assert.deepEqual(installProject({ projectRoot, agents: ['claude'], includeHook: false }).hooks, [])
    assert.equal(existsSync(join(projectRoot, '.claude/settings.json')), false)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('runs the project-installed MCP server when there is one, so starting it needs no network', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    assert.throws(() => installProject({ projectRoot, agents: ['copilot'], mcp: 'local' }), /npm i -D @c2n\/mcp/)
    mkdirSync(join(projectRoot, 'node_modules/@c2n/mcp/dist'), { recursive: true })
    writeFileSync(join(projectRoot, 'node_modules/@c2n/mcp/dist/cli.js'), '')
    const result = installProject({ projectRoot, agents: ['copilot', 'claude', 'codex'] })

    assert.equal(result.mcp, 'local')
    const vscode = JSON.parse(readFileSync(join(projectRoot, '.vscode/mcp.json'), 'utf8'))
    assert.deepEqual(vscode.servers.c2n, { type: 'stdio', command: 'node', args: ['${workspaceFolder}/node_modules/@c2n/mcp/dist/cli.js'] })
    const claude = JSON.parse(readFileSync(join(projectRoot, '.mcp.json'), 'utf8'))
    assert.deepEqual(claude.mcpServers.c2n.args, ['node_modules/@c2n/mcp/dist/cli.js'])
    const settings = JSON.parse(readFileSync(join(projectRoot, '.claude/settings.json'), 'utf8'))
    assert.equal(settings.hooks.PostToolUse[0].hooks[0].command, 'node "$CLAUDE_PROJECT_DIR/node_modules/@c2n/mcp/dist/cli.js" validate --hook')
    assert.match(readFileSync(join(projectRoot, '.codex/config.toml'), 'utf8'), /command = "node"\nargs = \["node_modules\/@c2n\/mcp\/dist\/cli\.js"\]/)

    assert.equal(installProject({ projectRoot, agents: ['claude'], mcp: 'npx' }).mcp, 'npx')
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test("names the project's own package manager when --mcp local finds no @c2n/mcp", () => {
  const workspace = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    const projectRoot = join(workspace, 'apps/web')
    mkdirSync(projectRoot, { recursive: true })
    writeFileSync(join(projectRoot, 'package.json'), '{"name":"web"}\n')
    const local = () => installProject({ projectRoot, agents: ['copilot'], mcp: 'local' })
    assert.throws(local, /npm i -D @c2n\/mcp@/)

    // A workspace package: the lockfile sits at the workspace root.
    writeFileSync(join(workspace, 'pnpm-lock.yaml'), '')
    assert.throws(local, /pnpm add -D @c2n\/mcp@/)
    rmSync(join(workspace, 'pnpm-lock.yaml'))

    writeFileSync(join(workspace, 'yarn.lock'), '')
    assert.throws(local, /yarn add -D @c2n\/mcp@/)
    writeFileSync(join(workspace, '.pnp.cjs'), '')
    assert.throws(local, /Plug'n'Play.*nodeLinker: node-modules/)

    // A workspace package that declares Yarn itself: .pnp.cjs is still found at the workspace root.
    writeFileSync(join(projectRoot, 'package.json'), '{"name":"web","packageManager":"yarn@4.5.0"}\n')
    assert.throws(local, /Plug'n'Play/)
    rmSync(join(workspace, '.pnp.cjs'))
    rmSync(join(workspace, 'yarn.lock'))

    // At a pnpm workspace's root, pnpm needs -w.
    writeFileSync(join(workspace, 'pnpm-lock.yaml'), '')
    writeFileSync(join(workspace, 'pnpm-workspace.yaml'), 'packages: [apps/*]\n')
    assert.throws(() => installProject({ projectRoot: workspace, agents: ['copilot'], mcp: 'local' }), /pnpm add -Dw @c2n\/mcp@/)
    rmSync(join(workspace, 'pnpm-lock.yaml'))

    // At a Yarn workspace's root, Yarn 1 needs -W; a lockfile above a workspace's root says nothing.
    writeFileSync(join(workspace, 'yarn.lock'), '')
    writeFileSync(join(workspace, 'package.json'), '{"workspaces":["apps/*"]}\n')
    assert.throws(() => installProject({ projectRoot: workspace, agents: ['copilot'], mcp: 'local' }), /yarn add -D -W @c2n\/mcp@/)
    // Yarn 2 and later (.yarnrc.yml, or a __metadata header in yarn.lock) add to the root as they are, and have no -W.
    writeFileSync(join(workspace, '.yarnrc.yml'), 'nodeLinker: node-modules\n')
    assert.throws(() => installProject({ projectRoot: workspace, agents: ['copilot'], mcp: 'local' }), /: yarn add -D @c2n\/mcp@/)
    rmSync(join(workspace, '.yarnrc.yml'))
    writeFileSync(join(workspace, 'yarn.lock'), '__metadata:\n  version: 8\n')
    assert.throws(() => installProject({ projectRoot: workspace, agents: ['copilot'], mcp: 'local' }), /: yarn add -D @c2n\/mcp@/)
    writeFileSync(join(workspace, 'yarn.lock'), '')
    // pnpm-workspace.yaml names pnpm even before a lockfile is written.
    rmSync(join(workspace, 'yarn.lock'))
    assert.throws(() => installProject({ projectRoot: workspace, agents: ['copilot'], mcp: 'local' }), /pnpm add -Dw @c2n\/mcp@/)
    // pnpm's workspace is pnpm-workspace.yaml, not the workspaces field.
    rmSync(join(workspace, 'pnpm-workspace.yaml'))
    writeFileSync(join(workspace, 'pnpm-lock.yaml'), '')
    assert.throws(() => installProject({ projectRoot: workspace, agents: ['copilot'], mcp: 'local' }), /: pnpm add -D @c2n\/mcp@/)
    rmSync(join(workspace, 'pnpm-lock.yaml'))
    writeFileSync(join(projectRoot, 'package.json'), '{"name":"web"}\n')
    const outside = join(workspace, 'yarn.lock')
    mkdirSync(join(workspace, 'inner/apps/web'), { recursive: true })
    writeFileSync(join(workspace, 'inner/package.json'), '{"workspaces":["apps/*"]}\n')
    writeFileSync(outside, '')
    assert.throws(() => installProject({ projectRoot: join(workspace, 'inner/apps/web'), agents: ['copilot'], mcp: 'local' }), /npm i -D @c2n\/mcp@/)
    rmSync(outside)
    rmSync(join(workspace, 'package.json'))

    // A lockfile above the repository (.git) says nothing about a project inside it.
    const standalone = join(workspace, 'standalone')
    mkdirSync(join(standalone, '.git'), { recursive: true })
    writeFileSync(join(standalone, 'package.json'), '{"name":"standalone"}\n')
    writeFileSync(join(workspace, 'yarn.lock'), '')
    assert.throws(() => installProject({ projectRoot: standalone, agents: ['copilot'], mcp: 'local' }), /npm i -D @c2n\/mcp@/)
    rmSync(join(workspace, 'yarn.lock'))

    // The packageManager field wins over a lockfile further up.
    writeFileSync(join(workspace, 'yarn.lock'), '')
    writeFileSync(join(projectRoot, 'package.json'), '{"name":"web","packageManager":"bun@1.2.0"}\n')
    assert.throws(local, /bun add -d @c2n\/mcp@/)
    rmSync(join(workspace, 'yarn.lock'))
    assert.ok(!existsSync(join(projectRoot, '.vscode')), 'a refused install writes nothing')
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test('refuses to replace a different skill under a c2n name, and copies nothing then', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    mkdirSync(join(projectRoot, '.agents/skills/c2n-upgrade'), { recursive: true })
    writeFileSync(join(projectRoot, '.agents/skills/c2n-upgrade/SKILL.md'), '---\nname: my-upgrade\n---\n')
    assert.throws(() => installProject({ projectRoot, includeMcp: false }), /Refusing to replace a different skill/)
    // Claude's location comes first, and is not written either.
    assert.equal(existsSync(join(projectRoot, '.claude/skills/c2n-components')), false)
    assert.equal(existsSync(join(projectRoot, 'CLAUDE.md')), false)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('writes what Prettier keeps, and leaves a file the app reformatted alone when nothing in it changed', async () => {
  const prettier = await import('prettier')
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    writeFileSync(join(projectRoot, 'CLAUDE.md'), '# App\n')
    // The app's own settings, sorted keys and a bracket inside a string included.
    mkdirSync(join(projectRoot, '.claude'), { recursive: true })
    writeFileSync(join(projectRoot, '.claude/settings.json'), '{ "permissions": { "allow": ["Read(src/[id].ts)"] } }\n')
    installProject({ projectRoot })
    const files = [
      '.mcp.json',
      '.agents/mcp_config.json',
      '.vscode/mcp.json',
      '.claude/settings.json',
      'CLAUDE.md',
      'AGENTS.md',
      '.github/copilot-instructions.md',
    ]
    // Prettier's defaults, as in an app with no configuration of its own.
    const format = (file: string) => prettier.format(readFileSync(join(projectRoot, file), 'utf8'), { filepath: file })
    for (const file of files) assert.equal(await format(file), readFileSync(join(projectRoot, file), 'utf8'), `${file} as Prettier writes it`)

    // The app formats everything it committed (its own Prettier, on commit), every shipped skill file included, then installs again.
    const skills = ['.claude/skills', '.agents/skills', '.github/skills'].flatMap((location) =>
      ['c2n-components', 'c2n-upgrade'].flatMap((name) => listFiles(join(projectRoot, location, name)).map((file) => join(location, name, file))),
    )
    const formattable = skills.filter((file) => /\.(md|ya?ml|json)$/.test(file))
    assert.ok(formattable.some((file) => file.endsWith('.yaml')) && formattable.some((file) => file.endsWith('frameworks.md')))
    for (const file of [...files, ...formattable]) writeFileSync(join(projectRoot, file), await format(file))
    const formatted = new Map([...files, ...formattable].map((file) => [file, readFileSync(join(projectRoot, file), 'utf8')]))
    installProject({ projectRoot })
    for (const [file, text] of formatted) assert.equal(readFileSync(join(projectRoot, file), 'utf8'), text, `${file} left as the app formatted it`)

    // A real change is still written, whatever the key order of the rest.
    writeFileSync(join(projectRoot, '.mcp.json'), '{ "mcpServers": { "c2n": { "command": "old" } } }\n')
    installProject({ projectRoot })
    assert.equal(JSON.parse(readFileSync(join(projectRoot, '.mcp.json'), 'utf8')).mcpServers.c2n.command, 'npx')
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('leaves the c2n MCP entry alone when only its key order differs', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    installProject({ projectRoot, agents: ['claude'] })
    const file = join(projectRoot, '.mcp.json')
    const { mcpServers } = JSON.parse(readFileSync(file, 'utf8'))
    const sorted = `{"mcpServers":{"c2n":{"args":${JSON.stringify(mcpServers.c2n.args)},"command":"npx","type":"stdio"}}}\n`
    writeFileSync(file, sorted)
    installProject({ projectRoot, agents: ['claude'] })
    assert.equal(readFileSync(file, 'utf8'), sorted)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('replaces only the first rules block, so an older installer and this one agree on the marker', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    installProject({ projectRoot, agents: ['codex'] })
    const file = join(projectRoot, 'AGENTS.md')
    const block = readFileSync(file, 'utf8')
    // The marker every release wrote: an older installer still finds this block and replaces it in place.
    assert.match(block, /<!-- c2n:start \(managed by `npx c2n-skill install`, edits inside are replaced\) -->/)
    const old = '<!-- c2n:start (managed by `npx c2n-skill install`, edits inside are replaced) -->\nold rules\n<!-- c2n:end -->\n'
    writeFileSync(file, `${block}\n${old}`)
    const before = readFileSync(file, 'utf8')
    installProject({ projectRoot, agents: ['codex'] })
    installProject({ projectRoot, agents: ['codex'] })
    assert.equal(readFileSync(file, 'utf8'), before)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('copies the skills again when the package ships other files, and restores a missing one', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    const folder = join(projectRoot, '.claude/skills/c2n-components')
    const skill = join(folder, 'SKILL.md')
    const shipped = readFileSync(skill, 'utf8')
    // An install from another release: its stamp names other files, so every file is copied over.
    writeFileSync(skill, shipped.replace(/^description: /m, 'description:  '))
    writeFileSync(join(folder, '.c2n-skill'), 'from another release\n')
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    assert.equal(readFileSync(skill, 'utf8'), shipped)
    // An older installer run since copied its own files and left the stamp: the wording differs, so they are replaced.
    writeFileSync(skill, shipped.replace('# c2n components', '# c2n components (an older release)'))
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    assert.equal(readFileSync(skill, 'utf8'), shipped)
    // Only punctuation differs (`__` against `--` in a variable name): still another release's text.
    const theming = join(folder, 'references/theming.md')
    const shippedTheming = readFileSync(theming, 'utf8')
    assert.match(shippedTheming, /__/)
    writeFileSync(theming, shippedTheming.replace('__', '--'))
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    assert.equal(readFileSync(theming, 'utf8'), shippedTheming)
    // A file an earlier release copied and this one no longer ships is taken out; one the app added stays, and so
    // does a file outside the folder that a stamp names.
    writeFileSync(join(folder, 'references/old-guide.md'), 'Outdated.\n')
    writeFileSync(join(folder, 'references/our-conventions.md'), 'Ours.\n')
    writeFileSync(join(projectRoot, 'keep.md'), 'Keep.\n')
    writeFileSync(join(folder, '.c2n-skill'), 'from another release\nSKILL.md\nreferences/old-guide.md\n../../../keep.md\n')
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    assert.equal(existsSync(join(folder, 'references/old-guide.md')), false)
    assert.equal(existsSync(join(folder, 'references/our-conventions.md')), true)
    assert.equal(existsSync(join(projectRoot, 'keep.md')), true)
    // A symlinked folder inside the skill folder does not lead a stamp's entry outside it.
    mkdirSync(join(projectRoot, 'outside'))
    writeFileSync(join(projectRoot, 'outside/precious.md'), 'Mine.\n')
    symlinkSync(join(projectRoot, 'outside'), join(folder, 'linked'))
    writeFileSync(join(folder, '.c2n-skill'), 'from another release\nlinked/precious.md\n')
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    assert.equal(existsSync(join(projectRoot, 'outside/precious.md')), true)
    rmSync(join(folder, 'references/theming.md'))
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    assert.equal(existsSync(join(folder, 'references/theming.md')), true)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('leaves a reformatted .codex/config.toml alone when the server did not change', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    installProject({ projectRoot, agents: ['codex'] })
    const file = join(projectRoot, '.codex/config.toml')
    const restyled = readFileSync(file, 'utf8')
      .replace('args = [', 'args = [ ')
      .replace(/(args = .*)\]$/m, '$1 ]')
    writeFileSync(file, restyled)
    installProject({ projectRoot, agents: ['codex'] })
    assert.equal(readFileSync(file, 'utf8'), restyled)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test("leaves a skill folder that is the package's own (a symlink to it) as it is, stamp included", () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    const source = fileURLToPath(new URL('../skills/c2n-components', import.meta.url))
    mkdirSync(join(projectRoot, '.claude/skills'), { recursive: true })
    symlinkSync(source, join(projectRoot, '.claude/skills/c2n-components'))
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    assert.equal(existsSync(join(source, '.c2n-skill')), false)
    assert.equal(lstatSync(join(projectRoot, '.claude/skills/c2n-components')).isSymbolicLink(), true)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('rewrites the rules block when only its line breaks changed, and names the scoped command in it', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    installProject({ projectRoot, agents: ['codex'] })
    const file = join(projectRoot, 'AGENTS.md')
    const written = readFileSync(file, 'utf8')
    assert.match(written, /Refresh this block and the c2n skills with `npx @c2n\/skill install`/)
    // The list run into one paragraph: the same words, but no longer a list.
    writeFileSync(file, written.replace(/\n- /g, ' - '))
    installProject({ projectRoot, agents: ['codex'] })
    assert.equal(readFileSync(file, 'utf8'), written)
    // A list item nested under the one before: the same words, another structure.
    writeFileSync(file, written.replace(/\n- /, '\n  - '))
    installProject({ projectRoot, agents: ['codex'] })
    assert.equal(readFileSync(file, 'utf8'), written)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('refuses a rules block whose end marker is gone, instead of replacing what follows it on the next install', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    const file = join(projectRoot, 'AGENTS.md')
    writeFileSync(file, '# App\n\n<!-- c2n:start (managed by `npx c2n-skill install`, edits inside are replaced) -->\nrules\n\n## Deploy notes\n')
    assert.throws(() => installProject({ projectRoot, agents: ['codex'] }), /no <!-- c2n:end --> line/)
    // Checked before anything is written.
    assert.equal(existsSync(join(projectRoot, '.agents/skills')), false)
    assert.match(readFileSync(file, 'utf8'), /## Deploy notes\n$/)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})

test('reads a stamp a Windows checkout wrote with CRLF line endings', () => {
  const projectRoot = mkdtempSync(join(tmpdir(), 'c2n-skill-'))
  try {
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    const folder = join(projectRoot, '.claude/skills/c2n-components')
    const stamp = join(folder, '.c2n-skill')
    writeFileSync(stamp, readFileSync(stamp, 'utf8').replace(/\n/g, '\r\n'))
    const skill = join(folder, 'SKILL.md')
    const restyled = readFileSync(skill, 'utf8').replace(/\n\n/, '\n\n\n')
    writeFileSync(skill, restyled)
    installProject({ projectRoot, agents: ['claude'], includeMcp: false })
    assert.equal(readFileSync(skill, 'utf8'), restyled)
  } finally {
    rmSync(projectRoot, { recursive: true, force: true })
  }
})
