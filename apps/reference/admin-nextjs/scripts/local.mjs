/** `pnpm run start:local`: the database in Docker, its tables and data, then the app. Safe to run again. */
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('..', import.meta.url)))

if (!existsSync('.env')) {
  writeFileSync('.env', readFileSync('.env.example', 'utf8').replace('replace-me', randomBytes(32).toString('base64')), { mode: 0o600 })
  console.log('Wrote .env')
}
const run = (command, args) => {
  const { status, error } = spawnSync(command, args, { stdio: 'inherit' })
  if (error)
    console.error(error.code === 'ENOENT' ? `"${command}" is not installed. To use a database of your own, set DATABASE_URL in .env: see README.md.` : error)
  if (status !== 0) process.exit(status ?? 1)
}
run('docker', ['compose', 'up', '--detach', '--wait'])
run('pnpm', ['run', 'db:migrate'])
run('pnpm', ['run', 'db:seed'])
run('pnpm', ['run', 'dev'])
