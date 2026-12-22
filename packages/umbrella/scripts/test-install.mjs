// Run after the workspace build. Resolve only the tarballs and the application's own packages.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const directory = mkdtempSync(join(tmpdir(), 'c2n-consumer-'))
function consumer(dependencies) {
  const app = mkdtempSync(join(directory, 'app-'))
  const run = (command, args) => execFileSync(command, args, { cwd: app, stdio: 'inherit' })
  writeFileSync(join(app, 'package.json'), JSON.stringify({ private: true, type: 'module', dependencies }))
  return {
    app,
    run,
    install: (...packages) => run('npm', ['install', '--ignore-scripts', '--no-fund', '--no-audit', ...packages]),
    load: (entries) => run(process.execPath, ['--input-type=module', '-e', entries.map((name) => `import ${JSON.stringify(name)}`).join('\n')]),
  }
}
try {
  const dependencies = {}
  for (const dir of ['core', 'tools/theme', 'icons/task-icons', 'icons/phosphor-icons', 'umbrella']) {
    const cwd = join(root, 'packages', dir)
    const { name, version } = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'))
    execFileSync('pnpm', ['pack', '--pack-destination', directory], { cwd, maxBuffer: 1 << 26 })
    dependencies[name] = `file:../${name.slice(1).replace('/', '-')}-${version}.tgz`
  }
  const { app, run, install, load } = consumer(dependencies)
  install()
  const base = '@c2n/components'
  const { installations } = JSON.parse(readFileSync(join(app, 'node_modules', base, 'custom-elements.json'), 'utf8'))
  const pkg = JSON.parse(readFileSync(join(app, 'node_modules', base, 'package.json'), 'utf8'))
  for (const peer of Object.keys(pkg.peerDependencies)) {
    assert.ok(!existsSync(join(app, 'node_modules', peer)), `Base install pulled in ${peer}`)
  }
  const entries = Object.keys(pkg.exports)
    .filter((key) => pkg.exports[key].default?.endsWith('.js'))
    .map((key) => base + key.slice(1))
  assert.deepEqual(Object.keys(installations).sort(), entries.sort())
  const groups = Map.groupBy(entries, (entry) => JSON.stringify(installations[entry].required))
  const minimal = groups.get('{}')
  assert.ok(minimal.includes(base + '/button') && minimal.includes(base + '/table'))
  load(minimal)
  console.log(`Loaded ${minimal.length} entries without optional peers`)
  const typeCheck = (source) => {
    writeFileSync(join(app, 'consumer.ts'), source)
    run(process.execPath, [
      join(root, 'node_modules/typescript/bin/tsc'),
      '--ignoreConfig',
      '--noEmit',
      '--strict',
      '--module',
      'preserve',
      '--target',
      'es2022',
      'consumer.ts',
    ])
  }
  typeCheck("import '@c2n/components/button'\nimport '@c2n/components/table'\n")
  install('react@19', '@types/react@19', 'vue@3')
  typeCheck(`
    import type {} from '@c2n/components/react/button'
    import type {} from '@c2n/components/vue/button'
    import type { JSX } from 'react'
    import type { GlobalComponents } from 'vue'
    export type ReactButton = JSX.IntrinsicElements['c2-button']
    export type VueButton = GlobalComponents['c2-button']
  `)
  // Each set of required peers gets its own node_modules so one entry cannot mask another's missing peer.
  for (const [peers, paths] of groups) {
    if (peers === '{}') continue
    const isolated = consumer({ ...dependencies, ...JSON.parse(peers) })
    isolated.install()
    isolated.load(paths)
  }
  console.log('Packed consumer imports passed')
} finally {
  rmSync(directory, { recursive: true, force: true })
}
