// Build the actual files served to readers, isolated from the docs site. Reuse the locked
// dependencies of each example app without editing its source or using its runtime helpers.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { chromium, expect } from '@playwright/test'

const ui = fileURLToPath(new URL('../', import.meta.url))
const controlled = process.env.BLOCK_AGENT_CONTROLLED === '1'
const fixtures = {
  html: '.',
  react: '../examples/trading-dashboard-react',
  vue: '../examples/support-inbox-vue',
  angular: '../examples/orders-admin-angular',
  lit: '.',
  astro: '.',
  svelte: '../examples/close-workbench-sveltekit',
  next: '../examples/log-lens-nextjs',
}
const config = {
  compilerOptions: { strict: true, skipLibCheck: true, target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', jsx: 'react-jsx', noEmit: true },
  include: ['src/**/*'],
}

async function build(target, folder, block) {
  const name = block
    .split('-')
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join('')
  const project = resolve(ui, fixtures[target])
  const modules = join(project, 'node_modules')
  if (target === 'next') {
    // Next.js installs missing type packages itself. Through one link to the example app that install would
    // replace the app's own packages, so link them one by one and add the @types/node Next.js looks for.
    const packages = readdirSync(modules).filter((name) => name !== '@types')
    const types = readdirSync(join(modules, '@types')).map((name) => join('@types', name))
    mkdirSync(join(folder, 'node_modules/@types'), { recursive: true })
    for (const name of [...packages, ...types]) symlinkSync(join(modules, name), join(folder, 'node_modules', name))
    if (!types.includes('@types/node')) symlinkSync(resolve(ui, '../../node_modules/@types/node'), join(folder, 'node_modules/@types/node'), 'dir')
  } else symlinkSync(modules, join(folder, 'node_modules'), 'dir')
  const write = (filename, source) => {
    mkdirSync(dirname(join(folder, filename)), { recursive: true })
    writeFileSync(join(folder, filename), source)
  }
  const run = (bin, ...args) =>
    // The site’s own node_modules has no Vite binary: the workspace root pins it.
    execFileSync([modules, resolve(ui, '../../node_modules')].map((dir) => join(dir, '.bin', bin)).find(existsSync) ?? bin, args, {
      cwd: folder,
      stdio: 'inherit',
      // With CI set, Next.js reports a missing package instead of installing it.
      env: { ...process.env, CI: '1', NEXT_TELEMETRY_DISABLED: '1', NG_CLI_ANALYTICS: 'false' },
    })
  const framework = target === 'next' ? 'react' : target
  const path = `blocks/${block}/${framework}.json`
  const files =
    block === 'table-integration'
      ? [
          ['model.ts', 'model.ts.txt'],
          target === 'react'
            ? [`${name}.tsx`, 'react.tsx.txt']
            : target === 'vue'
              ? [`${name}.vue`, 'vue.vue.txt']
              : target === 'angular'
                ? [`${block}.component.ts`, 'angular.component.ts.txt']
                : [`${name}.svelte`, 'svelte.svelte.txt'],
        ].map(([filename, fixture]) => {
          const source = readFileSync(join(ui, 'scripts/fixtures/table-integration', fixture), 'utf8')
          return { filename, source, revision: createHash('sha256').update(source).digest('hex') }
        })
      : JSON.parse(readFileSync(join(ui, 'dist', path), 'utf8')).files
  write('package.json', JSON.stringify({ name: 'block-test', type: 'module', private: true }))
  write('tsconfig.json', JSON.stringify(config))
  write('src/style.d.ts', "declare module '*.css'")
  const filenames = new Set()
  for (const { filename, source, revision } of files) {
    expect(createHash('sha256').update(source).digest('hex')).toBe(revision)
    if (!/^[\w-]+[\w.-]*\.(?:tsx?|[cm]?js|css|html|vue|svelte|astro|svg)$/.test(filename) || filenames.has(filename))
      throw new Error('Invalid or duplicate filename: ' + filename)
    filenames.add(filename)
    write((target === 'html' ? '' : 'src/') + filename, source)
  }
  const useHost = block === 'agent-workspace' && controlled
  const hostImport = "import { initialHostState, createHostAction } from './agent-host'\n"
  const reactHost = `import {useState} from 'react'
  ${hostImport}
  function Controlled(){
    const [state,setState]=useState(initialHostState)
    const [onAction]=useState(()=>createHostAction(setState))
    return <Block { ...{state,onAction} } />
  }`
  if (useHost) write('src/agent-host.ts', readFileSync(join(ui, 'scripts/fixtures/agent-workspace-host.ts'), 'utf8'))
  const theme = "import '@c2n/components/theme.css'\n"
  const html = '<div id="app"></div><script type="module" src="/src/main.ts"></script>'
  write('index.html', html)
  switch (target) {
    case 'html':
      write('index.html', `<script type="module">\n${theme}</script>\n${files[0].source}`)
      if (useHost) {
        const script = files.find((file) => file.filename === 'agent-workspace.js').source
        write(
          'agent-workspace.js',
          `import {initialHostState,createHostAction} from './src/agent-host.ts'\n${script.replace(/document\.querySelectorAll\('.agent-host'\)\.forEach.*$/, `const onAction = createHostAction(state => workspace.setState(state))\nconst workspace = mountAgentWorkspace(document.querySelector('.agent-host'), {state: initialHostState(), onAction})`)}`,
        )
      }
      break
    case 'react':
      write(
        'src/main.tsx',
        theme +
          `import { StrictMode } from 'react'
       import {createRoot} from 'react-dom/client'
       import Block from './${name}'
       ${useHost ? reactHost : ''}
       createRoot(document.querySelector('#app')!).render(<StrictMode>${useHost ? '<Controlled />' : '<Block />'}</StrictMode>)`,
      )
      write('index.html', html.replace('main.ts', 'main.tsx'))
      run('tsc')
      break
    case 'vue':
      write(
        'vite.config.ts',
        `import vue from '@vitejs/plugin-vue'
      export default {plugins:[vue({template:{compilerOptions:{isCustomElement: (tag) => tag.startsWith('c2-')}}})]}`,
      )
      write(
        'src/main.ts',
        theme +
          `import {createApp} from 'vue'
       import Block from './${name}.vue'
       ${
         block === 'chart-from-table' || block === 'table-integration'
           ? `createApp(Block).mount('#app')`
           : block === 'agent-workspace'
             ? useHost
               ? `import { shallowRef, h } from 'vue'\n${hostImport}\nconst state=shallowRef(initialHostState())\nconst onAction=createHostAction(next=>state.value=next)\ncreateApp({setup:()=>()=>h(Block,{state:state.value,onAction})}).mount('#app')`
               : `createApp(Block).mount('#app')`
             : block === 'code-walkthrough'
               ? `
       const read: string[] = []
       Object.assign(window, { read })
       createApp(Block, { offset: 40, onStepChange: (step: {id: string}) => read.push(step.id) }).mount('#app')`
               : block === 'validated-signup'
                 ? `
       let attempts = 0
       createApp(Block, {
         loginUrl: '/team/login',
         async onSignup(values: {fullName:string, company:string, email:string, password:string}, signal: AbortSignal) {
           if (signal.aborted || values.fullName !== 'Sam Rivera' || values.company !== 'Northwind' || values.password !== ' demo-password ') throw new Error('Invalid request')
           if (++attempts === 1) throw {email:'Use a different email.'}
           if (values.email !== 'new@example.com') throw new Error('Wrong email')
         }
       }).mount('#app')`
                 : block === 'broker-chatroom'
                   ? `
       let firstId: string | undefined
       createApp(Block, {
         async onSend(message: {id:string, type:string}) {
           if (!firstId) {
             firstId = message.id
             throw new Error('Offline')
           }
           if (message.type === 'text' && message.id !== firstId) throw new Error('Wrong retry')
         }
       }).mount('#app')`
                   : block === 'chat'
                     ? `
       let failedId: string | undefined
       createApp(Block, {
         async onSend(message: {id:string}, signal: AbortSignal) {
           if (!failedId) {
             failedId = message.id
             throw new Error('Offline')
           }
           if (message.id !== failedId || signal.aborted) throw new Error('Wrong retry')
           return {id: 'reply', text: 'Received', mine: false, time: '10:32'}
         }
       }).mount('#app')`
                     : `
       // Exercise the same integration an agent would make with an existing service.
       let first = true
       createApp(Block, {
         initial: { mentions: true, replies: false, digest: false },
         async onSave(values: {digest:boolean, replies:boolean}, signal: AbortSignal) {
           if (first) {
             first = false
             throw new Error('Offline')
           }
           if (!values.digest || values.replies || signal.aborted) throw new Error('Wrong draft')
         },
       }).mount('#app')`
       }`,
      )
      run('vue-tsc')
      break
    case 'angular': {
      const projectConfig = JSON.parse(readFileSync(join(project, 'angular.json'), 'utf8'))
      const options = Object.values(projectConfig.projects)[0].architect.build.options
      Object.assign(options, { baseHref: '/', tsConfig: 'tsconfig.app.json', styles: ['src/styles.css'] })
      write('src/styles.css', '@import "@c2n/components/theme.css";')
      write('angular.json', JSON.stringify(projectConfig))
      write('tsconfig.app.json', readFileSync(join(project, 'tsconfig.app.json')))
      write(
        'src/main.ts',
        `import {bootstrapApplication} from '@angular/platform-browser'
       import {${name}Component} from './${block}.component'
       ${
         useHost
           ? `import {Component, signal} from '@angular/core'
${hostImport}
@Component({selector:'app-host',imports:[${name}Component],template:'<app-${block} [state]="state()" [onAction]="onAction" />'})
class Host { state=signal(initialHostState()); onAction=createHostAction(next=>this.state.set(next)) }
bootstrapApplication(Host)`
           : `bootstrapApplication(${name}Component)`
       }`,
      )
      write('src/index.html', `<!doctype html><html><head></head><body>${useHost ? '<app-host></app-host>' : `<app-${block}></app-${block}>`}</body></html>`)
      run('ng', 'build')
      return 'dist'
    }
    case 'lit':
      // The fixture uses apps/ui's node_modules. Vite itself is pinned at the workspace root.
      write('tsconfig.json', JSON.stringify({ ...config, files: [resolve(ui, '../../node_modules/vite/client.d.ts')] }))
      write(
        'src/main.ts',
        theme +
          `import './${block}'` +
          (useHost
            ? `\n${hostImport}\nconst workspace=document.querySelector('app-${block}')! as import('./${block}').AgentWorkspace\nworkspace.state=initialHostState()\nworkspace.onAction=createHostAction(next=>workspace.state=next)`
            : ''),
      )
      write('index.html', `<app-${block}></app-${block}>` + html)
      run('tsc')
      break
    case 'astro':
      write('astro.config.mjs', "import lit from '@astrojs/lit'\nexport default {integrations: [lit()]}")
      write(
        'src/pages/index.astro',
        `---\n${theme}import Block from '../${name}.astro'\n---\n<html lang="en"><head><meta charset="utf-8" /></head><body><Block /><Block />${
          useHost
            ? `<script>
import {initialHostState, createHostAction} from '../agent-host'
const island=document.querySelector('astro-island')!
const connect=()=>{const workspace=island.querySelector('app-${block}')! as import('../${block}').AgentWorkspace; workspace.state=initialHostState();workspace.onAction=createHostAction(next=>workspace.state=next)}
if(island.hasAttribute('ssr')) island.addEventListener('astro:hydrate',connect,{once:true}); else connect()
</script>`
            : ''
        }</body></html>`,
      )
      run('astro', 'build')
      return 'dist'
    case 'svelte':
      write('tsconfig.json', readFileSync(join(project, 'tsconfig.json')))
      write(
        'vite.config.ts',
        `import adapter from '@sveltejs/adapter-static'
       import {sveltekit} from '@sveltejs/kit/vite'
       export default {plugins:[sveltekit({adapter: adapter({pages:'dist'})})]}`,
      )
      write('src/app.html', '<!doctype html><html lang="en"><head>%sveltekit.head%</head><body><div>%sveltekit.body%</div></body></html>')
      write('src/routes/+page.ts', 'export const prerender=true')
      // SvelteKit follows the signup link when prerendering. The host app supplies this page.
      if (block === 'validated-signup') {
        write('src/routes/login/+page.ts', 'export const prerender=true')
        write('src/routes/login/+page.svelte', '<h1>Log in</h1>')
      }
      write(
        'src/routes/+page.svelte',
        `<script lang="ts">\n${theme}import Block from '../${name}.svelte'
        ${
          useHost
            ? `import {initialHostState,createHostAction} from '../agent-host'\nlet hostState=$state.raw(initialHostState())\nconst onAction=createHostAction(next=>hostState=next)\n</script><Block state={hostState} {onAction} />`
            : block === 'chat'
              ? `let first = true
          async function onSend() {
            if (first) { first = false; throw new Error('Offline') }
            return {id: 'reply', text: 'Received', mine: false, time: '10:32'}
          }
          </script><Block {onSend} />`
              : block === 'code-walkthrough'
                ? '</script><Block display={{ lineNumbers: true, wrap: false }} />'
                : '</script><Block/>'
        }`,
      )
      run('svelte-kit', 'sync')
      run('svelte-check', '--fail-on-warnings')
      break
    case 'next':
      write('next.config.mjs', "export default {output:'export'}")
      write(
        'src/app/layout.tsx',
        theme + "export default function Layout({children}:{children:React.ReactNode}) {return <html lang='en'><body>{children}</body></html>}",
      )
      write(
        'src/app/page.tsx',
        useHost
          ? `'use client'\nimport Block from '../${name}'\n${reactHost.replace("'./agent-host'", "'../agent-host'")}\nexport default Controlled`
          : `import Block from '../${name}';export default function Page(){return <Block/>}`,
      )
      run('next', 'build', '--webpack')
      return 'out'
  }
  run('vite', 'build')
  return 'dist'
}

async function checkSignup(page, target) {
  const signup = page.locator('.validated-signup').first()
  await expect(signup).toHaveCSS('max-width', '860px')
  await expect(signup.locator('.signup-wordmark')).toHaveText('Wayline')
  const panel = signup.locator('c2-status-panel[status="success"][media="illustration"]')
  await expect(panel).toBeHidden()
  const login = signup.getByRole('link', { name: 'Log in' })
  const href = target === 'vue' ? '/team/login' : '/login'
  await expect(login).toHaveAttribute('href', href)
  const name = signup.getByRole('textbox', { name: 'Full name' })
  const company = signup.getByRole('textbox', { name: 'Company' })
  const email = signup.getByRole('textbox', { name: 'Work email' })
  const password = signup.locator('c2-password-field input')
  const submit = signup.getByRole('button', { name: 'Create account' })
  await submit.click()
  await expect(name).toBeFocused()
  await expect(name).toHaveAccessibleDescription(/name your teammates will see/)
  await name.fill('  Sam Rivera  ')
  await company.fill('  Northwind  ')
  await email.fill('invalid')
  await submit.click()
  await expect(email).toBeFocused()
  await email.fill('sam@example.com')
  await password.fill('short')
  await submit.click()
  await expect(password).toBeFocused()
  await expect(password).toHaveAccessibleDescription(/at least 12 characters/)
  await password.fill(' demo-password ')
  await password.press('Enter')
  if (target === 'vue') {
    await expect(email).toHaveAccessibleDescription(/Use a different email/)
    await expect(name).toHaveValue('  Sam Rivera  ')
    await expect(password).toHaveValue(' demo-password ')
    await email.fill('new@example.com')
    await submit.click()
  }
  await expect(panel.getByRole('heading', { name: 'Welcome to Wayline!' })).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', href)
  await expect(login).toHaveAttribute('href', href)
  await expect(login).toHaveCSS('min-height', '46px')
  await expect(panel.locator('[part=description]')).toHaveText(
    target === 'vue' ? 'Your account is ready. Log in with your work email and password to get started.' : 'Demo complete. No account was created.',
  )
  for (const [selector, pseudo] of [
    ['.signup-wordmark', '::before'],
    ['.signup-brand', '::after'],
    ['c2-status-panel [slot="media"]', null],
  ]) {
    const url = await signup.locator(selector).evaluate((node, pseudo) => getComputedStyle(node, pseudo).backgroundImage, pseudo)
    expect(url).toContain('url(')
    await page.evaluate(async (css) => {
      const image = new Image()
      image.src = css.slice(5, -2)
      await image.decode()
    }, url)
  }
  await expect(submit).toBeHidden()
  await expect(password).toHaveValue('')
  await expect(page).toHaveURL('https://consumer.test/')
  if (target === 'astro') await expect(page.locator('.validated-signup').last().getByRole('textbox').first()).toHaveValue('')
}

async function checkChat(page, target) {
  const chat = page.locator('.chat-panel').first()
  await expect(chat).toHaveCSS('max-width', '580px')
  const field = chat.getByRole('textbox', { name: 'Message' })
  const bubbles = chat.locator('.bubble')
  await expect(bubbles).toHaveCount(3)
  await expect(chat.getByText('No messages yet.', { exact: false })).toBeHidden()
  await expect(chat.locator('[slot="header-time"]')).toHaveCount(3)
  await expect(chat.getByRole('button', { name: 'Send message' })).toBeDisabled()
  await field.fill('Hi <Maya>')
  await field.press('Shift+Enter')
  await field.pressSequentially('3 works')
  await field.press('Enter')
  const withService = target === 'vue' || target === 'svelte'
  if (withService) {
    await expect(chat.getByRole('status')).toContainText('Couldn’t send')
    await expect(field).toHaveValue('Hi <Maya>\n3 works')
    await chat.getByRole('button', { name: 'Try again' }).press('Enter')
    await expect(bubbles.last()).toHaveText('Received')
  }
  await expect(bubbles).toHaveCount(withService ? 5 : 4)
  await expect(bubbles.nth(3)).toHaveText('Hi <Maya> 3 works')
  await expect(chat.locator('c2-chat-message').nth(3)).toHaveAttribute('align', 'right')
  await expect(field).toHaveValue('')
  if (target === 'astro') {
    const second = page.locator('.chat-panel').nth(1)
    await expect(second.locator('.bubble')).toHaveCount(3)
    await second.getByRole('textbox').fill('Independent')
    await second.getByRole('button', { name: 'Send message' }).click()
    await expect(second.locator('.bubble').last()).toHaveText('Independent')
    await expect(bubbles).toHaveCount(4)
  }
}

async function checkBrokerChatroom(page, target) {
  const panel = page.locator('.broker-chatroom').first()
  await expect(panel).toHaveCSS('max-width', '760px')
  const messages = panel.locator('c2-chat-message')
  await expect(messages).toHaveCount(11)
  await expect(panel.locator('.report')).toHaveCount(5)
  const fills = await messages.evaluateAll((rows) =>
    rows.map((row) => ({
      author: row.querySelector('[slot="title"]').textContent.trim(),
      color: getComputedStyle(row.querySelector('.bubble, .report')).backgroundColor,
    })),
  )
  expect(new Set(fills.map(({ color }) => color)).size).toBe(2)
  for (const author of new Set(fills.map((row) => row.author))) {
    expect(new Set(fills.filter((row) => row.author === author).map((row) => row.color)).size).toBe(1)
  }
  await expect(panel.locator('.report[data-type=chart] c2-line-chart canvas').first()).toBeVisible()
  const table = panel.locator('.report[data-type=table]').first()
  const tableWidth = await table.evaluate((card) => card.getBoundingClientRect().width / card.closest('c2-chat-message').getBoundingClientRect().width)
  expect(tableWidth).toBeCloseTo(0.92, 2)
  const grid = table.getByRole('grid', { name: 'ACOSS · EUR' })
  await expect(grid.getByRole('columnheader')).toHaveCount(4)
  await expect(grid.getByRole('gridcell')).toHaveCount(32)
  await expect(panel.locator('[data-tone="changed"]')).toBeVisible()
  await expect(panel.locator('[data-tone="changed"]')).toContainText('◆ -2')
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read'])
  await table.hover()
  const tableRow = messages.filter({ has: page.locator('.report[data-type=table]') }).first()
  await expect(table.locator('c2-copy-button')).toHaveCount(0)
  const copy = tableRow.getByRole('button', { name: 'Copy message' })
  await expect(copy).toHaveCSS('opacity', '1')
  await copy.press('Enter')
  await expect(tableRow.locator('c2-copy-button')).toHaveJSProperty('copied', true)
  const data = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))
  expect(data.value).toHaveLength(8)
  expect(data.value[4]).toEqual(['5M', 3.1, 3.08, { value: -2, tone: 'changed' }])
  const field = panel.getByRole('textbox', { name: 'Message' })
  await field.fill('Check **5M**')
  await field.press('Enter')
  await expect(field).toHaveValue('')
  await expect(panel.locator('c2-markdown').last().locator('strong')).toHaveText('5M')
  await expect(messages).toHaveCount(12)
  const mine = messages.last()
  if (target === 'vue') {
    await expect(mine.locator('.delivery')).toContainText('Not sent')
    await mine.getByRole('button', { name: 'Try again' }).click()
    await expect(messages).toHaveCount(12)
  }
  await expect(mine.locator('.delivery')).toHaveCount(0)
  await mine.locator('.bubble').hover()
  await mine.getByRole('button', { name: /Edit message/ }).click()
  await mine.getByRole('textbox').fill('Revised **5M**')
  await mine.getByRole('button', { name: 'Save' }).click()
  await expect(mine.locator('c2-markdown')).toHaveJSProperty('value', 'Revised **5M**')
  await panel.getByRole('radio', { name: 'JSON' }).click()
  const editor = panel.locator('c2-code-editor')
  await expect(editor).toHaveJSProperty('engine', 'codemirror')
  await expect(editor).toHaveJSProperty('lineNumbers', false)
  await expect(panel.locator('.json-actions svg')).toBeVisible()
  await expect(panel.locator('.json-actions c2-button')).toHaveCSS('width', '34px')
  await expect(editor.getByRole('textbox', { name: 'JSON message' })).toBeVisible()
  await expect(panel.locator('.composer-tools .json-actions')).toBeVisible()
  await expect(panel.locator('c2-chat-input:visible')).toHaveCount(0)
  const send = panel.locator('.json-actions').getByRole('button', { name: 'Send message' })
  await panel.getByRole('button', { name: 'Chart example' }).click()
  await panel.locator('c2-json-form').getByRole('spinbutton').first().fill('42')
  await panel.locator('c2-json-editor').getByRole('button', { name: 'Code', exact: true }).click()
  await expect(editor.locator('.cm-content')).toContainText('"type": "chart"')
  await expect(editor.locator('.cm-content')).toContainText('42')
  await expect(mine.locator('[slot=title]')).toHaveText('Alex Morgan')
  await send.click()
  await expect(messages).toHaveCount(13)
  await expect(mine.locator('c2-line-chart canvas').first()).toBeVisible()
  await expect(mine.locator('c2-line-chart [part=legend-item]')).toHaveText(['Placed', 'Filled'])
  await expect(mine.locator('c2-line-chart')).toHaveCSS('height', '196px')
  await expect(mine.locator('c2-line-chart')).toHaveJSProperty('points', 'always')
  await expect(mine.locator('c2-line-chart')).toHaveAttribute('reference-lines', /Target/)
  await expect(mine.locator('c2-table,c2-button-group')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Table example' }).click()
  await send.click()
  await expect(mine.getByRole('columnheader')).toHaveCount(3)
  await expect(mine.locator('c2-line-chart,c2-button-group')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Value example' }).click()
  await send.click()
  await expect(mine.locator('c2-stat')).toHaveJSProperty('value', '52')
  await expect(mine.locator('c2-markdown,c2-table,c2-line-chart')).toHaveCount(0)
  const fieldJson = editor.getByRole('textbox', { name: 'JSON message' })
  await fieldJson.focus()
  await page.keyboard.insertText('{"type":"value","title":"Count","value":12}')
  await panel.getByRole('button', { name: 'Format', exact: true }).click()
  await expect(editor.locator('.cm-line')).toHaveCount(5)
  await send.click()
  await expect(mine.locator('c2-stat')).toHaveJSProperty('value', '12')
  await panel.getByRole('button', { name: 'LF example' }).click()
  await send.click()
  await expect(mine.locator('dd')).toHaveText(['Treasury buys', '25m', '3.08%', 'desk’s 5M · 14:49 ↗'])
  await expect(mine.locator('c2-badge')).toHaveText(['Request', '✓ Filled 14:54'])
  await panel.getByRole('button', { name: 'Trade example' }).click()
  await send.click()
  await expect(mine.locator('c2-badge')).toHaveText(['Trade', '✓ In OMS · A-20481'])
  await expect(mine.locator('b')).toHaveText('25m at 3.08%')
  await mine.locator('.report').hover()
  await mine.getByRole('button', { name: 'Edit message', exact: true }).click()
  await panel.locator('c2-json-editor').getByRole('button', { name: 'Code', exact: true }).click()
  await expect(editor.locator('.cm-content')).toContainText('A-20481')
  await fieldJson.focus()
  await fieldJson.press('ControlOrMeta+a')
  await page.keyboard.insertText('{"type":"value","title":"Revised","value":42}')
  await panel.locator('.json-actions').getByRole('button', { name: 'Save' }).click()
  await expect(mine.locator('c2-stat')).toHaveJSProperty('value', '42')
  await expect(mine.locator('.message-actions small')).toHaveText('Edited')
  await expect(editor).toHaveJSProperty('value', '')
  await expect(mine).toHaveAttribute('align', 'right')
  await expect(mine.locator('c2-table,c2-line-chart,dl')).toHaveCount(0)
  if (target === 'astro') await expect(page.locator('.broker-chatroom').last().locator('c2-chat-message')).toHaveCount(11)
}

async function checkAgentWorkspace(page, target) {
  const panel = page.locator('.agent-workspace').first()
  await expect(panel).toBeVisible()
  const input = panel.getByRole('textbox', { name: 'Message to release assistant' })
  if (controlled) {
    await expect(panel.getByText('Host connected.', { exact: true })).toBeVisible()
    await input.fill('Wait for reply')
    await input.press('Enter')
    await panel.getByRole('button', { name: 'Stop', exact: true }).click()
    await expect(panel.getByText('Stopped', { exact: true })).toBeVisible()
    await expect(input).toBeFocused()
    await panel.getByRole('button', { name: 'Retry' }).click()
    await expect(panel.getByText('Host draft', { exact: true })).toBeVisible()
    await panel.getByRole('button', { name: 'Decline', exact: true }).click()
    await expect(panel.getByText('Host declined.', { exact: true })).toBeVisible()
    await expect(input).toBeFocused()
    await panel.getByRole('button', { name: 'New conversation' }).click()
    await input.fill('Prepare a release brief')
    await input.press('Enter')
    await panel.getByRole('button', { name: 'Approve', exact: true }).click()
    await expect(panel.getByText('Host approved.', { exact: true })).toBeVisible()
    await expect(input).toBeFocused()
    if (target === 'astro') await expect(page.locator('.agent-workspace').last().locator('c2-chat-message')).toHaveCount(0)
    return
  }
  await input.fill('Prepare a release brief')
  await input.press('Enter')
  await expect(panel.getByRole('button', { name: 'Approve', exact: true })).toBeEnabled()
  await expect(panel.locator('.agent-artifact')).toBeVisible()
  await expect(panel.getByText('Used 3 sources', { exact: true })).toBeVisible()
  await panel.locator('c2-citation-list summary').click()
  await expect(panel.getByText('REL-21', { exact: true })).toBeVisible()
  await panel.locator('c2-citation-list summary').click()
  if (target === 'astro') await expect(page.locator('.agent-workspace').last().locator('c2-chat-message')).toHaveCount(0)
  await panel.getByRole('button', { name: 'Approve', exact: true }).click()
  await expect(panel.getByText('The preview brief was approved.', { exact: true })).toBeVisible()
  await expect(input).toBeFocused()
  await panel.getByRole('button', { name: 'New conversation' }).click()
  await input.fill('fail')
  await input.press('Enter')
  await panel.getByRole('button', { name: 'Retry' }).click()
  await panel.getByRole('button', { name: 'Decline', exact: true }).click()
  await expect(panel.getByText('Publication declined. The draft stays available.', { exact: true })).toBeVisible()
  await expect(panel.locator('c2-chat-message[align="right"]')).toHaveCount(1)
}

async function checkChartFromTable(page, target) {
  const root = page.locator('.chart-from-table').first()
  const table = root.locator('c2-table')
  const chart = root.locator('c2-bar-chart')
  const status = root.locator('[data-chart-status]')
  const scope = root.locator('c2-select')
  async function choose(value) {
    await scope.locator('button#button').click()
    await scope.locator(`c2-list-item[value="${value}"]`).click()
  }
  await expect(status).toHaveText('6 records')
  await expect(chart).toHaveJSProperty('data', [
    { region: 'Americas', amount: 3000 },
    { region: 'Asia Pacific', amount: 2300 },
    { region: 'Europe', amount: 2100 },
  ])
  await table.locator('.row--body[data-row-key="1"] c2-checkbox').click()
  await choose('selected')
  await expect(status).toHaveText('1 record')
  await expect(chart).toHaveJSProperty('data', [{ region: 'Europe', amount: 1200 }])
  await table.locator('.row--body[data-row-key="2"] c2-checkbox').click()
  await expect(chart).toHaveJSProperty('data', [{ region: 'Europe', amount: 2100 }])
  await choose('filtered')
  await table.evaluate((element) => element.setSearch('Brio'))
  await expect(status).toHaveText('1 record')
  await expect(chart).toHaveJSProperty('data', [{ region: 'Europe', amount: 900 }])
  await table.evaluate((element) => element.clearSelection())
  await choose('selected')
  await expect(status).toHaveText('No records for this view.')
  await expect(chart).toHaveJSProperty('data', [])
  await table.evaluate((element) => {
    const read = element.getExportData.bind(element)
    element.getExportData = () => {
      element.getExportData = read
      return Promise.reject(new Error('Offline'))
    }
  })
  await choose('filtered')
  await expect(status).toContainText('Could not read')
  await root.getByRole('button', { name: 'Retry' }).click()
  await expect(status).toHaveText('1 record')
  if (target === 'astro') await expect(page.locator('.chart-from-table').last().locator('[data-chart-status]')).toHaveText('6 records')
}

async function checkCodeWalkthrough(page, target) {
  const root = page.locator('.code-walkthrough').first()
  const viewer = root.locator('.walkthrough-panel c2-code-viewer')
  const link = (name) => root.getByRole('link', { name, exact: true })
  const offset = target === 'vue' ? 40 : 24
  async function expectStep(name, file, lines) {
    await expect(viewer.locator('[slot="title"]')).toHaveText(file)
    await expect(viewer).toHaveJSProperty('highlightLines', lines)
    await expect(viewer).toBeInViewport({ ratio: 1 })
    await expect(link(name)).toHaveAttribute('aria-current', 'true')
    await expect(root.locator('.walkthrough-step[data-active] h3')).toHaveText(name)
  }
  const steps = [
    ['Read the query', 'orders.ts', '4-5'],
    ['Filter the orders', 'orders.ts', '7-9'],
    ['Show the count', 'search.ts', '6-7'],
    ['Read the query', 'orders.ts', '4-5'],
  ]
  await expect(root.locator('.walkthrough-columns')).toHaveCSS('display', 'grid')
  await expectStep(...steps[0])
  await expect(viewer).toHaveJSProperty('lineNumbers', true)
  expect(await viewer.evaluate((element) => !!element.wrap)).toBe(target !== 'svelte')
  if (target === 'svelte') await expect(root.locator('c2-code-viewer[wrap]')).toHaveCount(0)
  await expect(viewer.locator('.highlighted')).toHaveCount(2)
  for (const step of steps) {
    const heading = root.getByRole('heading', { name: step[0] })
    await heading.evaluate((element, top) => window.scrollBy({ top: element.getBoundingClientRect().top - top, behavior: 'instant' }), offset)
    await expectStep(...step)
  }
  for (const step of steps) {
    await link(step[0]).press('Enter')
    await expectStep(...step)
    await expect(root.getByRole('heading', { name: step[0] })).toBeFocused()
  }
  if (target === 'vue') expect(await page.evaluate(() => window.read)).toEqual(['filter', 'count', 'read', 'filter', 'count', 'read'])
  if (target === 'astro') {
    const second = page.locator('.code-walkthrough').last()
    await second.getByRole('link', { name: 'Show the count', exact: true }).press('Enter')
    await expect(second.locator('.walkthrough-panel c2-code-viewer [slot="title"]')).toHaveText('search.ts')
    await expect(second.getByRole('heading', { name: 'Show the count' })).toBeFocused()
  }
  // Hiding the block, as in a closed tab, and showing it again keeps the step and reports nothing.
  // Let the last link's own scroll end first: the list holds that link's step until the page has been still for a while.
  await page.evaluate(async () => {
    let [top, since] = [window.scrollY, performance.now()]
    while (performance.now() - since < 400) {
      await new Promise(requestAnimationFrame)
      if (window.scrollY !== top) [top, since] = [window.scrollY, performance.now()]
    }
  })
  await root
    .getByRole('heading', { name: 'Show the count' })
    .evaluate((element, top) => window.scrollBy({ top: element.getBoundingClientRect().top - top, behavior: 'instant' }), offset)
  await expectStep(...steps[2])
  const reported = target === 'vue' ? await page.evaluate(() => window.read.length) : 0
  const place = await page.evaluate(() => window.scrollY)
  for (const display of ['none', '']) {
    await root.evaluate(
      (element, { value, top }) => {
        element.style.display = value
        if (!value) window.scrollTo({ top, behavior: 'instant' })
        return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 50))))
      },
      { value: display, top: place },
    )
  }
  await expectStep(...steps[2])
  if (target === 'vue') expect(await page.evaluate(() => window.read.length)).toBe(reported)
  // In a short window the pinned code scrolls to the step's lines.
  await page.setViewportSize({ width: 844, height: 300 })
  for (const step of steps) {
    await link(step[0]).press('Enter')
    await expect(viewer).toHaveJSProperty('highlightLines', step[2])
    await expect
      .poll(() =>
        viewer.evaluate((element) => {
          const body = element.shadowRoot.querySelector('[part="body"]').getBoundingClientRect()
          const lines = [...element.shadowRoot.querySelectorAll('.highlighted')].map((line) => line.getBoundingClientRect())
          if (!lines.length) return false
          const middle = (lines[0].top + lines.at(-1).bottom) / 2
          return middle > body.top && middle < body.bottom
        }),
      )
      .toBe(true)
  }
  await page.setViewportSize({ width: 390, height: 800 })
  await expect(viewer).toBeHidden()
  const excerpt = root.locator('.walkthrough-step').last().locator('c2-code-viewer')
  await expect(excerpt).toBeVisible()
  await expect(excerpt.locator('[slot="title"]')).toHaveText('search.ts')
  await expect(excerpt).toHaveJSProperty('startLine', 6)
  expect(await excerpt.evaluate((element) => element.source)).toMatch(/^const .*\nreturn .*$/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
}

async function checkTableIntegration(page) {
  const table = page.locator('c2-table')
  const row = (key) => table.locator(`.row--body[data-row-key="${key}"]`)
  await expect(table.getByRole('grid')).toHaveAttribute('aria-rowcount', '302')
  await expect(row('0').getByRole('gridcell', { name: /Framework content Ticket 0/ })).toBeVisible()
  await table.getByRole('button', { name: 'Open only' }).click()
  await expect(table.getByRole('grid')).toHaveAttribute('aria-rowcount', '152')
  await expect(row('1')).toHaveCount(0)
  await table.getByRole('button', { name: 'Filter Status' }).click()
  await table.getByRole('button', { name: 'Closed only' }).click()
  await expect(row('1').getByRole('gridcell', { name: /Framework content Ticket 1/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await table.evaluate((element) => element.scrollToIndex(80))
  await expect(row('161').getByRole('gridcell', { name: /Framework content Ticket 161/ })).toBeVisible()
  await expect
    .poll(() =>
      table.evaluate((element) => {
        const slots = [...element.querySelectorAll('[data-slot-row]')].map((child) => child.slot).sort()
        const expected = element.renderedRange.rows.map(({ line }) => `cell:${line}:description`).sort()
        return slots.length < 45 && JSON.stringify(slots) === JSON.stringify(expected)
      }),
    )
    .toBe(true)
  await table.getByRole('button', { name: 'Clear status' }).click()
  await expect(table.getByRole('grid')).toHaveAttribute('aria-rowcount', '302')
  await expect(row('0').getByRole('gridcell', { name: /Framework content Ticket 0/ })).toBeVisible()
}

async function check(browser, root, target, block) {
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    const path = resolve(root, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))
    if (url.hostname !== 'consumer.test' || relative(root, path).startsWith('..')) return route.abort()
    return route.fulfill({ path })
  })
  try {
    if (target === 'astro') {
      const html = readFileSync(join(root, 'index.html'), 'utf8')
      expect(html).toContain('<astro-island')
      expect(html).toContain(
        block === 'chart-from-table'
          ? 'Revenue by region'
          : block === 'code-walkthrough'
            ? 'Filter the orders'
            : block === 'agent-workspace'
              ? 'Release assistant'
              : block === 'validated-signup'
                ? 'Create your account'
                : block === 'notification-settings'
                  ? 'Weekly digest'
                  : 'Maya Chen',
      )
      expect(html).toContain('shadowrootmode="open"')
    }
    await page.goto('https://consumer.test/')
    // Both server-rendered islands expose controls before the client attaches their listeners.
    if (target === 'astro') await expect(page.locator('astro-island[client="load"]:not([ssr])')).toHaveCount(2)
    if (block === 'chart-from-table') {
      await checkChartFromTable(page, target)
      expect(errors).toEqual([])
      return
    }
    if (block === 'code-walkthrough') {
      await checkCodeWalkthrough(page, target)
      expect(errors).toEqual([])
      return
    }
    if (block === 'table-integration') {
      await checkTableIntegration(page)
      expect(errors).toEqual([])
      return
    }
    if (block === 'agent-workspace') {
      await checkAgentWorkspace(page, target)
      expect(errors).toEqual([])
      return
    }
    if (block === 'validated-signup') {
      await checkSignup(page, target)
      expect(errors).toEqual([])
      return
    }
    if (block === 'broker-chatroom') {
      await checkBrokerChatroom(page, target)
      expect(errors).toEqual([])
      return
    }
    if (block === 'chat') {
      await checkChat(page, target)
      expect(errors).toEqual([])
      return
    }
    const form = page.locator('.notification-settings').first()
    await expect(form).toHaveCSS('max-width', '470px')
    const digest = form.getByRole('switch', { name: 'Weekly digest' })
    await expect(form.getByRole('switch', { name: 'Mentions' })).toBeChecked()
    await digest.press('Space')
    const save = form.getByRole('button', { name: 'Save', exact: true })
    const status = form.locator('[data-notification-message] [role="status"]')
    await save.click()
    if (target === 'vue') {
      await expect(status).toContainText('Could not save')
      await expect(digest).toBeChecked()
      await save.click()
      await expect(status).toContainText('Preferences saved.')
    } else {
      await expect(status).toContainText('Saved until you leave.')
    }
    await digest.press('Space')
    await form.getByRole('button', { name: 'Discard' }).click()
    await expect(digest).toBeChecked()
    await expect(status).toHaveText('Changes discarded.')
    await expect(status).toBeEmpty()
    if (target === 'astro') {
      const islands = page.locator('astro-island[client="load"]')
      await expect(islands).toHaveCount(2)
      const second = islands.last().getByRole('switch', { name: 'Weekly digest' })
      await expect(second).not.toBeChecked()
      await second.press('Space')
      await expect(islands.last().getByRole('button', { name: 'Discard' })).toBeVisible()
      await expect(save).toBeHidden()
    }
    expect(errors).toEqual([])
  } catch (error) {
    console.error(await page.locator('body').ariaSnapshot())
    throw error
  } finally {
    if (errors.length) console.error(errors)
    await page.close()
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  for (const block of [
    'table-integration',
    'code-walkthrough',
    'chart-from-table',
    'agent-workspace',
    'validated-signup',
    'broker-chatroom',
    'chat',
    'notification-settings',
  ]) {
    if (process.env.BLOCK && process.env.BLOCK !== block) continue
    for (const target of Object.keys(fixtures)) {
      if (block === 'table-integration' && !['react', 'vue', 'angular', 'svelte'].includes(target)) continue
      if (process.argv.length > 2 && !process.argv.slice(2).includes(target)) continue
      const dir = mkdtempSync(join(realpathSync(tmpdir()), 'c2n-block-'))
      console.log('Checking ' + block + ' ' + target)
      try {
        const out = await build(target, dir, block)
        await check(browser, join(dir, out), target, block)
        console.log('Passed ' + block + ' ' + target)
      } catch (error) {
        console.error(error)
        process.exitCode = 1
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    }
  }
} finally {
  await browser.close()
}
