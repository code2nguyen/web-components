// Keep the default skills-only command in sync with the public skill folders.
// The repository also contains maintainer skills, so always select these explicitly.
//
// The match is exact, on purpose: every folder under packages/tools/skill/skills with a SKILL.md, as `--skill <name>`
// flags sorted by name, on one line (no `\` continuation). /llms.txt gives the non-interactive form agents run
// without a terminal (`npx -y … -a <agent> -y`). Run: `pnpm run check:ai-docs` (also part of `check:agent-docs`).
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const skills = 'packages/tools/skill/skills'
const names = readdirSync(new URL(skills, root))
  .filter((name) => existsSync(new URL(`${skills}/${name}/SKILL.md`, root)))
  .sort()
if (!names.length) throw new Error(`No public skills found in ${skills}`)

const flags = names.map((name) => `--skill ${name}`).join(' ')
const command = `npx skills add code2nguyen/web-components ${flags}`
const rule = `on one line, exactly as shown: one --skill flag per folder with a SKILL.md in ${skills}, sorted by name`
const pages = ['README.md', 'packages/tools/skill/README.md', 'apps/ui/src/content/guides/ai-tools.mdx']
for (const page of pages) {
  if (
    !read(page)
      .split(/\r?\n/)
      .some((line) => line.trim() === command)
  ) {
    console.error(`${page} is missing the default installation example. Expected, ${rule}:\n  ${command}`)
    process.exitCode = 1
  }
}

// The Astro endpoint embeds Markdown inline code in a TypeScript template literal. Agents run it without a terminal,
// so it names the agent and skips every prompt.
const endpoint = 'apps/ui/src/pages/llms.txt.ts'
const agentCommand = `npx -y skills add code2nguyen/web-components ${flags} -a <agent> -y`
if (!read(endpoint).includes('\\`' + agentCommand + '\\`')) {
  console.error(`${endpoint} is missing the non-interactive installation example. Expected, ${rule}:\n  ${agentCommand}`)
  process.exitCode = 1
}
