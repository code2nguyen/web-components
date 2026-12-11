import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const hook = join(root, 'hooks/validate.mjs')
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version

function fixture() {
  const project = mkdtempSync(join(tmpdir(), 'c2n-plugin-hook-'))
  const bin = join(project, 'bin')
  mkdirSync(bin)
  const command = join(bin, 'npx')
  writeFileSync(command, '#!/bin/sh\nprintf "%s\\n" "$@" > "$C2N_TEST_ARGS"\ncat > "$C2N_TEST_INPUT"\nexit 2\n')
  chmodSync(command, 0o755)
  const args = join(project, 'args.txt')
  const stdin = join(project, 'stdin.txt')
  const run = (file: string) => {
    const event = JSON.stringify({ tool_input: { file_path: file } })
    const result = spawnSync(process.execPath, [hook], {
      input: event,
      encoding: 'utf8',
      env: { ...process.env, CLAUDE_PROJECT_DIR: project, C2N_TEST_ARGS: args, C2N_TEST_INPUT: stdin, PATH: `${bin}${delimiter}${process.env.PATH}` },
    })
    return { result, event }
  }
  return { project, args, stdin, run, clean: () => rmSync(project, { recursive: true, force: true }) }
}

test('plugin hook validates an edited c2n application file and forwards Claude hook input', () => {
  const { project, args, stdin, run, clean } = fixture()
  try {
    writeFileSync(join(project, 'package.json'), JSON.stringify({ dependencies: { '@c2n/components': '1.0.35' } }))
    mkdirSync(join(project, 'src'))
    const { result, event } = run(join(project, 'src/page.tsx'))
    assert.equal(result.status, 2)
    assert.equal(readFileSync(args, 'utf8'), `-y\n@c2n/mcp@${version}\nvalidate\n--hook\n`)
    assert.equal(readFileSync(stdin, 'utf8'), event)
  } finally {
    clean()
  }
})

test('plugin hook stays out of unrelated projects and files outside the project', () => {
  const { project, args, run, clean } = fixture()
  try {
    writeFileSync(join(project, 'package.json'), JSON.stringify({ devDependencies: { '@c2n/skill': '1.0.35', '@c2n/theme': '1.0.35' } }))
    assert.equal(run(join(project, 'src/page.tsx')).result.status, 0)
    assert.equal(existsSync(args), false)
    writeFileSync(join(project, 'package.json'), JSON.stringify({ dependencies: { '@c2n/components': '1.0.35' } }))
    assert.equal(run(join(dirname(project), 'outside.tsx')).result.status, 0)
    assert.equal(existsSync(args), false)
  } finally {
    clean()
  }
})

test('project-installed Claude hook takes precedence when the plugin is enabled too', () => {
  const { project, args, run, clean } = fixture()
  try {
    writeFileSync(join(project, 'package.json'), JSON.stringify({ dependencies: { '@c2n/components': '1.0.35' } }))
    mkdirSync(join(project, '.claude'))
    writeFileSync(
      join(project, '.claude/settings.json'),
      JSON.stringify({ hooks: { PostToolUse: [{ matcher: 'Write|Edit|MultiEdit', hooks: [{ command: 'npx -y @c2n/mcp@1.0.35 validate --hook' }] }] } }),
    )
    assert.equal(run(join(project, 'src/page.tsx')).result.status, 0)
    assert.equal(existsSync(args), false)
  } finally {
    clean()
  }
})
