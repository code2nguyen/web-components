import type { FileBrowser, FileBrowserItem } from '@c2n/components/file-browser'
import type { Terminal, TerminalCommand, TerminalCommandContext, TerminalHandler } from '@c2n/components/terminal'

/**
 * Makes the developer-tool examples live. A `c2-terminal[data-terminal-demo]` gets a pretend command line for its handler,
 * and the commands of `data-terminal-run` (separated by `;`) fill its first screen as if they had been typed. A
 * `c2-file-browser` in an example plays the application: the browser never changes `items`, so each rename, move, delete
 * and desktop drop is applied here.
 */

const seeded = new WeakSet<Element>()
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true })
  })

// ANSI colours, as a real CLI prints them: green, red, yellow, cyan, grey and reset.
const green = (text: string) => `\u001b[32m${text}\u001b[0m`
const red = (text: string) => `\u001b[31m${text}\u001b[0m`
const yellow = (text: string) => `\u001b[33m${text}\u001b[0m`
const cyan = (text: string) => `\u001b[36m${text}\u001b[0m`
const dim = (text: string) => `\u001b[90m${text}\u001b[0m`

/** What `help` lists, for an example that does not list its own. */
const commands: TerminalCommand[] = [
  { name: 'deploy', description: 'Deploy a service: web, api or billing' },
  { name: 'logs', description: 'Follow the log of a service' },
  { name: 'status', description: 'Show every service' },
  { name: 'test', description: 'Run the tests' },
]
const gitCommand: TerminalCommand = { name: 'git', description: 'Show the state of the branch: git status, git log' }

const services = ['web', 'api', 'billing']
const requests = ['GET /products 200 18 ms', 'GET /cart 200 9 ms', 'POST /checkout 201 118 ms', 'GET /orders/A-1042 200 12 ms', 'GET /favicon.ico 404 2 ms']
const LOG_BACKLOG = 5
const LOG_LINES = 60

/** The last lines of a log at once, then one every half second while it is on screen. It ends by itself after half a minute. */
async function* logs(service: string, onScreen: () => boolean, signal: AbortSignal): AsyncIterable<string> {
  const line = (index: number, at: number) => {
    const request = requests[index % requests.length]
    return `${dim(new Date(at).toTimeString().slice(0, 8))} ${cyan(service)} ${request.includes(' 404 ') ? yellow(request) : request}`
  }
  for (let index = 0; index < LOG_BACKLOG; index += 1) yield line(index, Date.now() - (LOG_BACKLOG - index) * 1000)
  for (let index = LOG_BACKLOG; index < LOG_LINES;) {
    await wait(500, signal)
    if (signal.aborted) return
    if (onScreen()) yield line(index++, Date.now())
  }
}

/** Prints steps one after the other: at a human pace for a command somebody typed, at once for the first screen. */
async function* steps(lines: string[], pause: number, signal: AbortSignal): AsyncIterable<string> {
  for (const line of lines) {
    if (pause) await wait(pause, signal)
    if (signal.aborted) return
    yield line
  }
}

function git(args: string[]): string {
  if (args[0] === 'log')
    return [
      `${yellow('4f2a9c1')} Show the discount in the cart`,
      `${yellow('b81e07d')} Round totals to the cent`,
      `${yellow('09c3d5e')} Add order A-1042 to the tests`,
    ].join('\n')
  if (args[0] === 'status' || !args.length)
    return [
      'Changes not staged for commit:',
      red('  modified:   cart/total.ts'),
      red('  modified:   cart/total.test.ts'),
      'Untracked files:',
      red('  cart/coupon.ts'),
    ].join('\n')
  return red(`git ${args[0]} is not part of this example. Try git status or git log.`)
}

/** The pretend command line. `instant` is true while the first screen is filled. */
function acmeCli(instant: () => boolean, onScreen: () => boolean): TerminalHandler {
  return (_command: string, { name, args, print, signal }: TerminalCommandContext) => {
    const pause = instant() ? 0 : 600
    const service = args[0] ?? 'web'
    if ((name === 'deploy' || name === 'logs') && !services.includes(service))
      return print(`No service called ${service}. Services: ${services.join(', ')}`, { kind: 'error' })
    switch (name) {
      case 'deploy':
        // One service that fails, to see what a failure looks like.
        if (service === 'billing')
          return (async () => {
            for await (const line of steps([`Building ${cyan(service)} ... ${dim('12 s')}`, `Uploading 17 files ... ${dim('2 s')}`], pause, signal)) print(line)
            if (pause) await wait(pause, signal)
            print('Health check failed: no answer in 30 s\nStill running the last version, r-2042', { kind: 'error' })
          })()
        return steps(
          [
            `Building ${cyan(service)} ... ${dim('18 s')}`,
            `Uploading 42 files ... ${dim('3 s')}`,
            `${green('✓')} Deployed ${cyan(service)} to production ${dim(service === 'api' ? 'r-1187' : 'r-2043')}`,
          ],
          pause,
          signal,
        )
      case 'logs':
        return logs(service, onScreen, signal)
      case 'status':
        return [
          `${green('●')} web      r-2043  ${dim('6 of 6 running')}`,
          `${green('●')} api      r-1187  ${dim('4 of 4 running')}`,
          `${yellow('●')} billing  r-2042  ${dim('1 of 2 running')}`,
        ].join('\n')
      case 'test':
        return steps(
          [
            `${green('✓')} cart/total.test.ts ${dim('12 tests, 84 ms')}`,
            `${green('✓')} cart/coupon.test.ts ${dim('7 tests, 41 ms')}`,
            `\n${green('19 passed')} in 1.2 s`,
          ],
          pause,
          signal,
        )
      case 'git':
        return git(args)
      default:
        return print(`${name}: command not found. Type help for the list.`, { kind: 'error' })
    }
  }
}

const completions = [
  'deploy web',
  'deploy api',
  'deploy billing',
  'logs web',
  'logs api',
  'logs billing',
  'status',
  'test',
  'git status',
  'git log',
  'help',
  'clear',
]

async function wireTerminal(terminal: Terminal): Promise<void> {
  // Its first render has to be the one the server drew.
  await terminal.updateComplete
  let instant = true
  let onScreen = true
  new IntersectionObserver((entries) => (onScreen = entries.at(-1)!.isIntersecting)).observe(terminal)
  terminal.handler = acmeCli(
    () => instant,
    () => onScreen,
  )
  terminal.complete = (input) => completions.filter((line) => line.startsWith(input))
  const lines = (terminal.dataset.terminalRun ?? '').split(';').flatMap((line) => line.trim() || [])
  if (!terminal.commands.length) terminal.commands = lines.some((line) => line.startsWith('git')) ? [...commands, gitCommand] : commands
  for (const line of lines) await terminal.run(line)
  instant = false
}

function wireFileBrowser(browser: FileBrowser): void {
  let next = 1
  const update = (change: (items: FileBrowserItem[]) => FileBrowserItem[]) => (browser.items = change(browser.items))
  const inside = (items: FileBrowserItem[], ids: Set<string>): Set<string> => {
    // A deleted folder takes everything inside it along.
    let grown = true
    while (grown) {
      grown = false
      for (const item of items) {
        if (item.parent && ids.has(item.parent) && !ids.has(item.id)) {
          ids.add(item.id)
          grown = true
        }
      }
    }
    return ids
  }
  browser.addEventListener('item-rename', ({ detail }) =>
    update((items) => items.map((item) => (item.id === detail.item.id ? { ...item, name: detail.name } : item))),
  )
  browser.addEventListener('item-move', ({ detail }) => {
    const moving = new Set(detail.items.map((item) => item.id))
    update((items) => items.map((item) => (moving.has(item.id) ? { ...item, parent: detail.target || null } : item)))
  })
  browser.addEventListener('item-action', ({ detail }) => {
    if (detail.action !== 'delete') return
    update((items) => {
      const gone = inside(items, new Set(detail.items.map((item) => item.id)))
      return items.filter((item) => !gone.has(item.id))
    })
  })
  browser.addEventListener('files-drop', ({ detail }) =>
    update((items) => [
      ...items,
      ...detail.files.map((file) => ({
        id: `upload-${next++}`,
        name: file.name,
        parent: detail.folder || null,
        kind: 'file' as const,
        size: file.size,
        type: file.type,
        modified: Date.now(),
      })),
    ]),
  )
}

function seedExamples(): void {
  // An element not upgraded yet is skipped: its module loads independently of this one, and its whenDefined below seeds it.
  document.querySelectorAll<Terminal>('c2-terminal[data-terminal-demo]').forEach((terminal) => {
    if (seeded.has(terminal) || !terminal.matches(':defined')) return
    seeded.add(terminal)
    void wireTerminal(terminal)
  })
  document.querySelectorAll<FileBrowser>('.example c2-file-browser, c2-file-browser[data-file-browser-demo="editable"]').forEach((browser) => {
    if (seeded.has(browser) || !browser.matches(':defined')) return
    wireFileBrowser(browser)
    seeded.add(browser)
  })
}

seedExamples()
for (const tag of ['c2-terminal', 'c2-file-browser']) void customElements.whenDefined(tag).then(seedExamples)
new MutationObserver(seedExamples).observe(document.documentElement, { childList: true, subtree: true })
document.addEventListener('astro:page-load', seedExamples)
