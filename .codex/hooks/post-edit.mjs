#!/usr/bin/env node
// Codex reports a whole apply_patch command. Feed each resulting file to Claude's single-file post-edit hook so
// formatting, c2 markup validation and docs MDX checks have one implementation for both agents.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, lstatSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()

export function editedFiles(input, cwd = root) {
  const paths = []
  if (typeof input?.file_path === 'string') paths.push(input.file_path)
  if (typeof input?.command === 'string') {
    for (const [, path] of input.command.matchAll(/^\*\*\* (?:Add File|Update File|Move to): (.+)$/gm)) paths.push(path)
  }
  return [...new Set(paths)].map((path) => resolve(cwd, path)).filter((path) => path.startsWith(root + sep) && existsSync(path) && lstatSync(path).isFile())
}

async function main() {
  let payload
  try {
    let data = ''
    for await (const chunk of process.stdin) data += chunk
    payload = JSON.parse(data)
  } catch {
    return
  }
  if (payload.tool_name !== 'apply_patch') return

  let findings = false
  for (const file of editedFiles(payload.tool_input, payload.cwd)) {
    const result = spawnSync(resolve(root, '.claude/hooks/post-edit.sh'), {
      cwd: root,
      env: { ...process.env, CLAUDE_PROJECT_DIR: root },
      input: JSON.stringify({ tool_input: { file_path: file } }),
      encoding: 'utf8',
    })
    if (result.status === 2) {
      process.stderr.write(result.stderr)
      findings = true
    }
  }
  if (findings) process.exitCode = 2
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
