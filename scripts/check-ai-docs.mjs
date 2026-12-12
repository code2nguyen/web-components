// Keep the default skills-only command in sync with the public skill folders.
// The repository also contains maintainer skills, so always select these explicitly.
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const skills = 'packages/tools/skill/skills'
const names = readdirSync(new URL(skills, root))
  .filter((name) => existsSync(new URL(`${skills}/${name}/SKILL.md`, root)))
  .sort()
if (!names.length) throw new Error(`No public skills found in ${skills}`)

const command = ['npx skills add code2nguyen/web-components', ...names.map((name) => `--skill ${name}`)].join(' ')
const pages = ['README.md', 'packages/tools/skill/README.md', 'apps/ui/src/content/guides/ai-tools.mdx']
for (const page of pages) {
  if (
    !read(page)
      .split(/\r?\n/)
      .some((line) => line.trim() === command)
  ) {
    console.error(`${page} is missing the default installation example. Expected ${command}`)
    process.exitCode = 1
  }
}

// The Astro endpoint embeds Markdown inline code in a TypeScript template literal.
const endpoint = 'apps/ui/src/pages/llms.txt.ts'
if (!read(endpoint).includes('\\`' + command + '\\`')) {
  console.error(`${endpoint} is missing the inline installation example. Expected ${command}`)
  process.exitCode = 1
}
