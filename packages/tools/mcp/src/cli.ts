#!/usr/bin/env node
/** stdio entry point: `npx -y @c2n/mcp` or `node dist/cli.js`; `c2n-mcp validate` runs the markup check instead. */
import { readFileSync } from 'node:fs'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { flushLogs } from './call-log.ts'
import { createServer } from './server.ts'

const args = process.argv.slice(2)
if (args[0] === 'changes') {
  const { runChanges } = await import('./changes-cli.ts')
  process.exitCode = runChanges(args.slice(1))
} else if (args[0] === 'validate') {
  // exitCode rather than exit(): piped stdout and stderr must flush before the process ends.
  const { runValidate } = await import('./validate-cli.ts')
  process.exitCode = await runValidate(args.slice(1))
} else if (args.includes('--help') || args.includes('-h')) {
  console.log(
    'c2n-mcp — c2n web-component documentation and generation tools over stdio\n\nUsage: c2n-mcp [--help] [--version]\n       c2n-mcp validate [paths…] [--strict] [--format json|text] | --hook [--errors-only]\n       c2n-mcp changes --from <version> [--to <version>] [--tags c2-table,c2-select] [--format json|text]',
  )
} else if (args.includes('--version') || args.includes('-v')) {
  const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }
  console.log(packageJson.version)
} else {
  const server = createServer()
  // The call log (C2N_MCP_LOG) writes after each answer: a client stopping the server closes stdin or sends a signal,
  // and neither lets a pending write run, so flush it then.
  if (process.env.C2N_MCP_LOG) {
    process.on('exit', flushLogs)
    process.stdin.once('close', flushLogs)
    // Flush, then die of the same signal, so a supervisor still sees how the server stopped.
    for (const signal of ['SIGTERM', 'SIGINT'] as const)
      process.once(signal, () => {
        flushLogs()
        // Die of the same signal, unless something else listens for it: then its own handler decides.
        if (process.listenerCount(signal) === 0) process.kill(process.pid, signal)
      })
  }
  await server.connect(new StdioServerTransport())
}
