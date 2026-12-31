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
  const { files, setup = '' } =
    block === 'table-integration'
      ? {
          files: [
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
          }),
        }
      : JSON.parse(readFileSync(join(ui, 'dist', path), 'utf8'))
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
  const auth = block === 'login' || block === 'account-security'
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
  // A host whose lists load after the first render.
  const late = `{passkeys:[],devices:[{id:'late',name:'Late device',detail:'Oslo',kind:'phone' as const}]}`
  // Preferences do the same, each other than its default.
  const preferencesType = '{mentions:boolean,replies:boolean,digest:boolean}'
  const latePreferences = '{mentions:false,replies:false,digest:true}'
  const reactLate =
    block === 'account-security'
      ? `import {useEffect,useState} from 'react'
type Lists = {passkeys:[],devices:{id:string,name:string,detail:string,kind:'phone'}[]}
function Late(){const [initial,load]=useState<Lists|null>(null);useEffect(()=>{const timer=setTimeout(()=>load(${late}),200);return()=>clearTimeout(timer)},[]);return <Block initial={initial} onLogOut={async()=>{}}/>}`
      : block === 'notification-settings'
        ? `import {useEffect,useState} from 'react'
type Preferences = ${preferencesType}
function Late(){const [initial,load]=useState<Preferences>();useEffect(()=>{const timer=setTimeout(()=>load(${latePreferences}),200);return()=>clearTimeout(timer)},[]);return <Block {...(initial ? {initial} : {})} onSave={async()=>{}}/>}`
        : ''
  // The first message fails, once the page has typed the next one. A retry must keep its ID.
  const chatService = (typed) => `let failedId${typed ? ': string | undefined' : ''}
async function onSend(message${typed ? ': { id: string; text: string }' : ''}) {
  if (message.text === 'Second') return
  if (!failedId) {
    failedId = message.id
    await new Promise((resolve) => addEventListener('fail-message', resolve, { once: true }))
    throw new Error('Offline')
  }
  if (message.id !== failedId) throw new Error('Wrong retry')
  return { id: 'reply', text: 'Received', mine: false, time: '10:32' }
}
`
  switch (target) {
    case 'html':
      write('index.html', `<meta charset="utf-8" /><script type="module">\n${theme}</script>\n${files[0].source}`)
      if (block === 'login' || block === 'account-security') {
        // A second copy whose host connects only some functions.
        const markup = files[0].source
        const section = markup.slice(markup.indexOf('>') + 1, markup.lastIndexOf('<script'))
        write('index.html', `<meta charset="utf-8" /><script type="module">\n${theme}</script>\n${markup}${section}`)
        const options =
          block === 'login'
            ? `{
          initial: 'new-password',
          onSendCode: async () => {},
          onVerifyCode: async () => {},
          onResetPassword: async ({ password }) => {
            if (password === 'an older password') throw { password: 'Choose a password you have not used before.' }
            if (password === 'an expired link') throw { token: 'This link has expired.' }
          },
        }`
            : '{ onLogOutOthers: async () => {} }'
        const script = files[1].source
        const mount = `mount${name}(root)`
        expect(script).toContain(mount)
        write(files[1].filename, script.replace(`root => ${mount}`, `(root, index) => mount${name}(root, index ? ${options} : {})`))
      }
      if (block === 'chat') {
        const script = files.find((file) => file.filename === 'chat.js').source
        expect(script).toContain('mountChat(root)')
        write('chat.js', chatService() + script.replace('mountChat(root)', 'mountChat(root, { onSend })'))
      }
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
       ${useHost ? reactHost : block === 'chat' ? chatService(true) : reactLate}
       createRoot(document.querySelector('#app')!).render(<StrictMode>${useHost ? '<Controlled />' : reactLate ? '<><Block /><Late /></>' : block === 'chat' ? '<Block onSend={onSend} />' : '<Block />'}</StrictMode>)`,
      )
      write('index.html', html.replace('main.ts', 'main.tsx'))
      run('tsc')
      break
    case 'vue':
      // Checked with the strict template settings c2n recommends to a Vue app.
      write('tsconfig.json', JSON.stringify({ ...config, extends: '@c2n/framework-types/tsconfig.vue.json' }))
      write(
        'vite.config.ts',
        `import vue from '@vitejs/plugin-vue'
      export default {plugins:[vue({template:{compilerOptions:{isCustomElement: (tag) => tag.startsWith('c2-')}}})]}`,
      )
      write(
        'src/main.ts',
        theme +
          `import '@c2n/components/vue'
       import {createApp} from 'vue'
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
               : block === 'login'
                 ? `
       import { h, ref } from 'vue'
       const calls: string[] = []
       const tick = ref(0)
       Object.assign(window, { calls, rerender: () => tick.value++ })
       let refused = false
       const options = {
         signupUrl: '/team/signup',
         async onLogin(values: {email:string, password:string}, signal: AbortSignal) {
           if (signal.aborted) throw new Error('Aborted')
           calls.push(values.email + ' ' + values.password)
           if (!refused) { refused = true; throw {form:'That email and password don’t match.'} }
         },
         async onSendCode(values: {email:string}) { calls.push('code ' + values.email) },
         async onVerifyCode(values: {email:string, code:string}) {
           calls.push(values.email + ' ' + values.code)
           if (values.code === '000000') throw {code:'That code has expired.'}
         },
       }
       // A parent that passes a new function on each of its renders.
       createApp({ setup: () => () => h(Block, { ...options, 'data-tick': tick.value, onLogin: (values: {email:string, password:string}, signal: AbortSignal) => options.onLogin(values, signal) }) }).mount('#app')`
                 : block === 'account-security'
                   ? `
       const calls: string[] = []
       Object.assign(window, { calls })
       import { h, shallowRef } from 'vue'
       let first = true
       const initial = shallowRef()
       setTimeout(() => {
         initial.value = {
           passkeys: [{id:'k1', name:'<b>Key</b>', detail:'Added today'}],
           devices: [{id:'d1', name:'Chrome', detail:'Lyon', kind:'computer', current:true}, {id:'d2', name:'Safari', detail:'Paris', kind:'phone'}],
         }
       }, 200)
       const options = {
         async onDeletePasskey(id: string) { calls.push('delete ' + id); throw {form:'Add a password first.'} },
         async onLogOut(id: string) { calls.push('logout ' + id); if (first) { first = false; throw new Error('Offline') } },
       }
       createApp({ setup: () => () => h(Block, { ...options, initial: initial.value }) }).mount('#app')`
                   : block === 'validated-signup'
                     ? `
       let attempts = 0
       createApp(Block, {
         loginUrl: '/team/login',
         async onSignup(values: {fullName:string, company:string, email:string, password:string}, signal: AbortSignal) {
           if (signal.aborted || values.fullName !== 'Sam Rivera' || values.company !== 'Northwind' || values.password !== ' demo-password ') throw new Error('Invalid request')
           if (++attempts === 1) throw {email:'Use a different email.', taken: true}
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
       ${chatService(true)}
       createApp(Block, { onSend }).mount('#app')`
                         : `
       // Exercise the same integration an agent would make with an existing service.
       let first = true
       import { h, shallowRef } from 'vue'
       const initial = shallowRef({ mentions: true, replies: true, digest: false })
       setTimeout(() => (initial.value = { mentions: true, replies: false, digest: false }), 200)
       const options = {
         async onSave(changes: {digest?:boolean}, signal: AbortSignal) {
           if (first) {
             first = false
             throw new Error('Offline')
           }
           if (JSON.stringify(changes) !== '{"digest":true}' || signal.aborted) throw new Error('Wrong changes')
         },
       }
       createApp({ setup: () => () => h(Block, { ...options, initial: initial.value }) }).mount('#app')`
       }`,
      )
      run('vue-tsc')
      break
    case 'angular': {
      const projectConfig = JSON.parse(readFileSync(join(project, 'angular.json'), 'utf8'))
      const options = Object.values(projectConfig.projects)[0].architect.build.options
      Object.assign(options, { baseHref: '/', tsConfig: 'tsconfig.app.json', styles: ['src/styles.css'] })
      write('src/styles.css', '@import "@c2n/components/theme.css";')
      // The limit of a new project, raised only when the block's instructions say so.
      const raised = setup.match(/anyComponentStyle budget to (\d+kB)/)?.[1]
      options.budgets = [{ type: 'anyComponentStyle', maximumError: raised ?? '8kB' }]
      write('angular.json', JSON.stringify(projectConfig))
      // As strict as a new project.
      const appConfig = JSON.parse(readFileSync(join(project, 'tsconfig.app.json'), 'utf8'))
      Object.assign(appConfig.compilerOptions, {
        noImplicitOverride: true,
        noPropertyAccessFromIndexSignature: true,
        noImplicitReturns: true,
        noFallthroughCasesInSwitch: true,
        isolatedModules: true,
      })
      Object.assign(appConfig.angularCompilerOptions, { strictInputAccessModifiers: true })
      write('tsconfig.app.json', JSON.stringify(appConfig))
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
           : block === 'account-security'
             ? `import {Component, signal} from '@angular/core'
@Component({selector:'app-host',imports:[${name}Component],template:'<app-${block} /><app-${block} [initial]="lists()" [onLogOut]="logOut" />'})
class Host { lists=signal<{passkeys:[],devices:{id:string,name:string,detail:string,kind:'phone'}[]}|null>(null); logOut=async()=>{}; constructor(){setTimeout(()=>this.lists.set(${late}),200)} }
bootstrapApplication(Host)`
             : block === 'notification-settings'
               ? `import {Component, signal} from '@angular/core'
@Component({selector:'app-host',imports:[${name}Component],template:'<app-${block} /><app-${block} [initial]="preferences()" [onSave]="save" />'})
class Host { preferences=signal<${preferencesType}|undefined>(undefined); save=async()=>{}; constructor(){setTimeout(()=>this.preferences.set(${latePreferences}),200)} }
bootstrapApplication(Host)`
               : block === 'chat'
                 ? `import {Component} from '@angular/core'
${chatService(true)}
@Component({selector:'app-host',imports:[${name}Component],template:'<app-${block} [onSend]="onSend" />'})
class Host { onSend=onSend }
bootstrapApplication(Host)`
                 : `bootstrapApplication(${name}Component)`
       }`,
      )
      write(
        'src/index.html',
        `<!doctype html><html><head></head><body>${useHost || block === 'account-security' || block === 'notification-settings' || block === 'chat' ? '<app-host></app-host>' : `<app-${block}></app-${block}>`}</body></html>`,
      )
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
      if (auth) {
        // A host may also define its function in the element, or assign its lists before the island hydrates.
        const source = files.find((file) => file.filename === block + '.ts').source
        const start = /constructor\(\) \{\s+super\(\)/
        expect(source).toMatch(start)
        const connected = source.replace(start, (code) => `${code}\n    this.${block === 'login' ? 'onLogin' : 'onLogOut'} = async () => {}`)
        write('src/connected.ts', connected.replace(`'app-${block}'`, `'app-connected'`))
        write('src/Connected.astro', files[0].source.replace(`'./${block}'`, "'./connected'"))
      }
      write('astro.config.mjs', "import lit from '@astrojs/lit'\nexport default {integrations: [lit()]}")
      write(
        'src/pages/index.astro',
        `---\n${theme}import Block from '../${name}.astro'\n${auth ? "import Connected from '../Connected.astro'\n" : ''}---\n<html lang="en"><head><meta charset="utf-8" /></head><body><Block />${auth ? '<Connected />' : ''}<Block />${
          useHost
            ? `<script>
import {initialHostState, createHostAction} from '../agent-host'
const island=document.querySelector('astro-island')!
const connect=()=>{const workspace=island.querySelector('app-${block}')! as import('../${block}').AgentWorkspace; workspace.state=initialHostState();workspace.onAction=createHostAction(next=>workspace.state=next)}
if(island.hasAttribute('ssr')) island.addEventListener('astro:hydrate',connect,{once:true}); else connect()
</script>`
            : block === 'login' || block === 'account-security'
              ? `<script is:inline>document.querySelectorAll('app-${block}')[1].${block === 'login' ? 'onLogin' : 'onLogOutOthers'} = async () => {}${
                  block === 'login'
                    ? ''
                    : `;document.querySelector('app-connected').initial = {passkeys:[{id:'p',name:'Real passkey',detail:''}],devices:['a','b','c'].map((id)=>({id,name:'Real '+id,detail:'',kind:'phone'}))}`
                }</script>`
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
      if (block === 'login') {
        write('src/routes/signup/+page.ts', 'export const prerender=true')
        write('src/routes/signup/+page.svelte', '<h1>Sign up</h1>')
      }
      write(
        'src/routes/+page.svelte',
        `<script lang="ts">\n${theme}import Block from '../${name}.svelte'
        ${
          useHost
            ? `import {initialHostState,createHostAction} from '../agent-host'\nlet hostState=$state.raw(initialHostState())\nconst onAction=createHostAction(next=>hostState=next)\n</script><Block state={hostState} {onAction} />`
            : block === 'account-security'
              ? `let initial = $state.raw<{passkeys:[],devices:{id:string,name:string,detail:string,kind:'phone'}[]}|null>(null)
        $effect(() => { const timer = setTimeout(() => initial = ${late}, 200); return () => clearTimeout(timer) })
        </script><Block /><Block {initial} onLogOut={async () => {}} />`
              : block === 'notification-settings'
                ? `let initial = $state.raw<${preferencesType}|undefined>()
        $effect(() => { const timer = setTimeout(() => initial = ${latePreferences}, 200); return () => clearTimeout(timer) })
        </script><Block /><Block {initial} onSave={async () => {}} />`
                : block === 'chat'
                  ? `${chatService(true)}</script><Block {onSend} />`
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
          : reactLate
            ? `'use client'\nimport Block from '../${name}'\n${reactLate}\nexport default function Page(){return <><Block/><Late/></>}`
            : `import Block from '../${name}';export default function Page(){return <Block/>}`,
      )
      run('next', 'build', '--webpack')
      return 'out'
  }
  run('vite', 'build')
  return 'dist'
}

async function checkLogin(page, target) {
  const login = page.locator('.login-card').first()
  const title = login.getByRole('heading', { level: 2 })
  const status = login.locator('[data-login-status]')
  const intro = login.locator('.login-intro')
  const email = login.getByRole('textbox', { name: 'Work email' })
  const password = login.locator('c2-password-field input').filter({ visible: true })
  const button = (name) => login.getByRole('button', { name, exact: true })
  await expect(login).toHaveCSS('max-width', '440px')
  await expect(title).toHaveText('Log in to Wayline')
  await expect(login.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', target === 'vue' ? '/team/signup' : '/signup')
  await button('Log in').click()
  await expect(email).toBeFocused()
  await email.fill('sam@example.com')
  if (target === 'vue') {
    await page.evaluate(() => window.rerender())
    await expect(page.locator('[data-tick="1"]')).toHaveCount(1)
    await expect(email).toHaveValue('sam@example.com')
  }
  await password.fill(' demo password ')
  await password.press('Enter')
  if (target === 'vue') {
    // This host connects no passkey and no password reset, so neither is offered.
    await expect(status).toHaveText('That email and password don’t match.')
    await expect(status).toHaveClass(/error/)
    await expect(password).toHaveValue(' demo password ')
    await expect(button('Use a passkey')).toHaveCount(0)
    await expect(button('Forgot your password?')).toHaveCount(0)
  } else {
    await expect(login.getByText('You’re logged in')).toBeFocused()
    await expect(login.getByText('Demo complete. Nobody was logged in.')).toBeVisible()
    await expect(password).toHaveCount(0)
    await page.reload()
    if (target === 'astro') await expect(page.locator('astro-island[client="load"]:not([ssr])')).toHaveCount(3)
    await email.fill('sam@example.com')
    await button('Forgot your password?').press('Enter')
    await expect(title).toHaveText('Reset your password')
    await expect(email).toBeFocused()
    await expect(email).toHaveValue('sam@example.com')
    await button('Send the link').click()
    await expect(title).toHaveText('Check your email')
    await expect(title).toBeFocused()
    await expect(intro).toHaveText('If sam@example.com has an account, a link to choose a new password is on its way.')
    await expect(email).toHaveCount(0)
    await button('Send it again').click()
    await expect(status).toContainText('a new link')
    await expect(login.locator('[data-sent="Sent again"]')).toHaveCount(1)
    await button('Back to log in').click()
    await expect(title).toHaveText('Log in to Wayline')
  }
  await button('Email me a code').click()
  await expect(title).toHaveText('Log in with a code')
  await expect(email).toHaveValue('sam@example.com')
  await button('Email me a code').click()
  await expect(title).toHaveText('Check your email')
  await expect(intro).toHaveText('If sam@example.com has an account, a code is on its way.')
  const code = login.locator('c2-otp-input input').first()
  await expect(code).toBeFocused()
  if (target === 'vue') {
    await page.keyboard.type('000000')
    await button('Log in').click()
    await expect(login.getByText('That code has expired.', { exact: true })).toBeVisible()
    await expect(intro).toHaveText('If sam@example.com has an account, a code is on its way.')
    await button('Resend code').click()
    await expect(status).toHaveText('If sam@example.com has an account, a new code is on its way.')
    await expect(login.locator('[data-sent="Sent again"]')).toHaveCount(1)
    await expect(login.getByText('That code has expired.', { exact: true })).toHaveCount(0)
    await expect(code).toBeFocused()
  }
  await page.keyboard.type('123456')
  await page.keyboard.press('Enter')
  await expect(login.getByText('You’re logged in')).toBeFocused()
  // Nothing of the step before stays under it.
  await expect(login.locator('.login-actions, c2-form').filter({ visible: true })).toHaveCount(0)
  if (target === 'vue')
    expect(await page.evaluate(() => window.calls)).toEqual([
      'sam@example.com  demo password ',
      'code sam@example.com',
      'sam@example.com 000000',
      'code sam@example.com',
      'sam@example.com 123456',
    ])
  if (target === 'html') {
    const reset = page.locator('.login-card').last()
    const field = reset.locator('c2-new-password-field input')
    const save = reset.getByRole('button', { name: 'Save password' })
    // A script can fill in what the field would not accept.
    await reset.locator('c2-new-password-field').evaluate((element) => (element.value = 'short'))
    await save.click()
    await expect(reset.getByText('Use at least 12 characters.', { exact: true }).filter({ visible: true })).toHaveCount(1)
    await field.fill('an older password')
    await save.click()
    await expect(reset.getByText('Choose a password you have not used before.', { exact: true })).toBeVisible()
    await expect(field).toBeFocused()
    await field.fill('an expired link')
    await save.click()
    await expect(reset.locator('[data-login-status]')).toHaveText('This link has expired.')
    await field.fill('a good new password')
    await save.click()
    await expect(reset.getByText('Password changed')).toBeFocused()
    // This host has no password login, so people go on with a code.
    await reset.getByRole('button', { name: 'Log in' }).click()
    await expect(reset.getByRole('heading', { level: 2 })).toHaveText('Log in with a code')
    await expect(reset.getByRole('button', { name: 'Use a password' })).toHaveCount(0)
  }
  if (target === 'astro') {
    // This one got its login function before it hydrated, so it drops the other ways to log in.
    const second = page.locator('.login-card').last()
    await expect(second.getByRole('heading', { level: 2 })).toHaveText('Log in to Wayline')
    await expect(second.getByRole('button', { name: 'Use a passkey' })).toHaveCount(0)
    await expect(second.locator('.login-actions')).toBeHidden()
    await second.getByRole('textbox', { name: 'Work email' }).fill('sam@example.com')
    await second.locator('c2-password-field input').fill('demo password')
    await second.getByRole('button', { name: 'Log in', exact: true }).click()
    await expect(second.getByText('You’re logged in')).toBeFocused()
    const connected = page.locator('app-connected')
    await expect(connected.getByRole('button', { name: 'Use a passkey' })).toHaveCount(0)
    await connected.getByRole('button', { name: 'Log in', exact: true }).click()
    await expect(connected.getByRole('textbox', { name: 'Work email' })).toBeFocused()
  }
}

async function checkAccountSecurity(page, target) {
  const root = page.locator('.account-security').first()
  const status = root.locator('[data-account-status]')
  const button = (name) => root.getByRole('button', { name, exact: true })
  // The buttons of the confirmation are slotted into its dialog, so they are found from the page.
  const answer = (name) => page.getByRole('button', { name, exact: true })
  await expect(root).toHaveCSS('max-width', '640px')
  await expect(root.getByText('This device')).toHaveCount(1)
  expect(await root.locator('[data-kind=phone]').evaluate((row) => getComputedStyle(row, '::before').maskImage)).toMatch(/phone|svg/)
  if (target === 'vue') {
    // A name from the service stays text.
    await expect(button('Add a passkey')).toHaveCount(0)
    await button('Delete <b>Key</b>').click()
    await answer('Delete').click()
    await expect(status).toHaveText('Add a password first.')
    await expect(root.locator('[data-kind=passkey] .failed')).toHaveText('Add a password first.')
    await expect(root.locator('[data-kind=passkey]')).toHaveCount(1)
    await button('Log out Safari').click()
    await expect(status).toHaveText('Couldn’t log out Safari. Try again.')
    await expect(root.locator('[data-kind=phone] .failed')).toHaveText('Couldn’t log out.')
    await expect(button('Log out Safari')).toBeFocused()
    await button('Log out Safari').click()
    await expect(status).toHaveText('Logged out Safari.')
    await expect(root.getByRole('heading', { name: 'Where you’re logged in' })).toBeFocused()
    await expect(button('Log out other devices')).toHaveCount(0)
    expect(await page.evaluate(() => window.calls)).toEqual(['delete k1', 'logout d2', 'logout d2'])
    return
  }
  await button('Delete MacBook Pro').click()
  await answer('Cancel').click()
  await expect(answer('Cancel')).toHaveCount(0)
  await expect(root.locator('[data-kind=passkey]')).toHaveCount(1)
  await button('Delete MacBook Pro').click()
  await answer('Delete').click()
  await expect(status).toHaveText('Deleted the passkey “MacBook Pro”.')
  await expect(root.getByText('No passkeys yet.')).toBeVisible()
  await expect(root.getByRole('heading', { name: 'Passkeys' })).toBeFocused()
  await button('Add a passkey').click()
  await expect(root.locator('[data-kind=passkey]')).toHaveText(/Demo passkey/)
  await expect(root.getByText('No passkeys yet.')).toBeHidden()
  await button('Log out Safari on iPhone').click()
  await expect(root.locator('[data-kind=phone]')).toHaveCount(0)
  await button('Log out other devices').click()
  await answer('Log out').last().click()
  await expect(status).toHaveText('Logged out your other devices.')
  await expect(root.getByText('Only this device is logged in.')).toBeVisible()
  await expect(root.locator('[data-kind=computer]')).toHaveCount(1)
  if (['react', 'next', 'angular', 'svelte'].includes(target)) {
    const late = page.locator('.account-security').last()
    await expect(late.locator('strong')).toHaveText(['Late device'])
    await expect(late.locator('[data-account-status]')).toHaveText('')
    await late.getByRole('button', { name: 'Log out Late device' }).click()
    await expect(late.locator('[data-account-status]')).toHaveText('Logged out Late device.')
  }
  if (target === 'html') {
    // Without the lists and with one function, there is one section and one button, and no sample data.
    const partial = page.locator('.account-security').last()
    await expect(partial.getByRole('heading')).toHaveText(['Where you’re logged in'])
    await expect(partial.getByRole('listitem')).toHaveCount(0)
    await expect(partial.getByRole('button')).toHaveCount(1)
    await partial.getByRole('button', { name: 'Log out other devices' }).click()
    await answer('Log out').last().click()
    await expect(partial.locator('[data-account-status]')).toHaveText('Logged out your other devices.')
  }
  if (target === 'astro') {
    // This one got a function before it hydrated, so it drops the sample data and the other actions.
    await expect(page.locator('.account-security').last().getByRole('button')).toHaveCount(1)
    await expect(page.locator('.account-security').last().getByRole('listitem')).toHaveCount(0)
    const connected = page.locator('app-connected')
    await expect(connected.getByRole('listitem')).toHaveCount(4)
    await expect(connected.locator('strong')).toHaveText(['Real passkey', 'Real a', 'Real b', 'Real c'])
    await expect(connected.getByRole('button', { name: 'Log out' })).toHaveCount(3)
  }
}

async function checkSignup(page, target) {
  const signup = page.locator('.validated-signup').first()
  await expect(signup).toHaveCSS('max-width', '860px')
  await expect(signup.locator('.signup-wordmark')).toHaveText('Wayline')
  const panel = signup.locator('c2-status-panel[status="success"][media="illustration"]')
  await expect(panel).toBeHidden()
  await expect(signup.getByRole('link', { name: 'Log in instead' })).toHaveCount(0)
  const login = signup.getByRole('link', { name: 'Log in', exact: true })
  const href = target === 'vue' ? '/team/login' : '/login'
  await expect(login).toHaveAttribute('href', href)
  const name = signup.getByRole('textbox', { name: 'Full name' })
  const company = signup.getByRole('textbox', { name: 'Company' })
  const email = signup.getByRole('textbox', { name: 'Work email' })
  const password = signup.locator('c2-new-password-field input')
  const submit = signup.getByRole('button', { name: 'Create account' })
  await submit.click()
  await expect(name).toBeFocused()
  await expect(name).toHaveAccessibleDescription(/Enter your full name/)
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
    await expect(signup.getByRole('link', { name: 'Log in instead' })).toHaveAttribute('href', href)
    await expect(name).toHaveValue('  Sam Rivera  ')
    await expect(password).toHaveValue(' demo-password ')
    await email.fill('new@example.com')
    await expect(signup.getByRole('link', { name: 'Log in instead' })).toHaveCount(0)
    await submit.click()
  }
  await expect(panel.getByRole('heading', { name: 'Welcome to Wayline!' })).toBeVisible()
  await expect(panel.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', href)
  await expect(login).toHaveAttribute('href', href)
  await expect(login).toHaveCSS('min-height', '46px')
  await expect(panel.locator('[part=description]')).toHaveText(
    target === 'vue' ? 'Your account is ready. Log in to get started.' : 'Demo complete. No account was created.',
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
  await expect(bubbles).toHaveCount(4)
  await expect(chat.getByText('No messages yet.', { exact: false })).toBeHidden()
  await expect(chat.locator('.info').first()).toHaveText('10:24')
  await expect(chat.locator('c2-chat-message').nth(1)).toHaveCSS('margin-top', '-10px')
  await expect(chat.getByRole('button', { name: 'Send message' })).toBeDisabled()
  await field.fill('Hi <Maya>')
  await field.press('Shift+Enter')
  await field.pressSequentially('3 works')
  await field.press('Enter')
  const withService = ['html', 'react', 'vue', 'angular', 'svelte'].includes(target)
  const rows = chat.locator('c2-chat-message')
  await expect(field).toHaveValue('')
  await expect(rows.nth(4).locator('.bubble')).toHaveText('Hi <Maya> 3 works')
  await expect(rows.nth(4)).toHaveAttribute('align', 'right')
  if (withService) {
    await expect(rows.nth(4).locator('.info')).toContainText('Sending…')
    await field.fill('Second')
    await field.press('Enter')
    await expect(rows.nth(5).locator('.info')).toContainText('Sending…')
    await page.evaluate(() => dispatchEvent(new Event('fail-message')))
    await expect(rows.nth(4).locator('.info')).toContainText('Not sent')
    await expect(rows.nth(5).locator('.info')).toContainText('Sent')
    await rows.nth(4).getByRole('button', { name: 'Try again' }).press('Enter')
    await expect(field).toBeFocused()
    await expect(bubbles.last()).toHaveText('Received')
    await expect(rows.nth(4).locator('.info')).toContainText('Read')
    await field.fill('Fails')
    await field.press('Enter')
    await rows.nth(7).getByRole('button', { name: 'Discard' }).press('Enter')
    await expect(bubbles.last()).toHaveText('Received')
  } else {
    await expect(rows.nth(4).locator('.info')).toContainText('Sent')
  }
  await expect(bubbles).toHaveCount(withService ? 7 : 5)
  if (target === 'astro') {
    const second = page.locator('.chat-panel').nth(1)
    await expect(second.locator('.bubble')).toHaveCount(4)
    await second.getByRole('textbox').fill('Independent')
    await second.getByRole('button', { name: 'Send message' }).click()
    await expect(second.locator('.bubble').last()).toHaveText('Independent')
    await expect(bubbles).toHaveCount(5)
  }
}

async function checkBrokerChatroom(page, target) {
  const panel = page.locator('.broker-chatroom').first()
  await expect(panel).toHaveCSS('max-width', '760px')
  const messages = panel.locator('c2-chat-message')
  await expect(messages).toHaveCount(11)
  await expect(panel.locator('.report')).toHaveCount(5)
  // One's own bubbles and cards are tinted, those of the other person are neutral, each kind with a single fill.
  const fills = await messages.evaluateAll((rows) =>
    rows.map((row) => {
      const surface = row.querySelector('.bubble, .report')
      return { kind: row.querySelector('.sender').textContent.trim() + ' ' + surface.className, color: getComputedStyle(surface).backgroundColor }
    }),
  )
  const kinds = new Set(fills.map(({ kind }) => kind)).size
  expect(kinds).toBe(4)
  expect(new Set(fills.map(({ color }) => color)).size).toBe(kinds)
  expect(new Set(fills.map(({ kind, color }) => kind + color)).size).toBe(kinds)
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
  // The first thing done on the page: a listener that waits for a later render, or for hydration, loses it.
  const history = messages.nth(1)
  await history.locator('.bubble').hover()
  await history.getByRole('button', { name: /Edit message/ }).click()
  await history.getByRole('textbox').fill('Updated at noon')
  await history.getByRole('textbox').press('Enter')
  await expect(history.locator('.info')).toContainText('Edited')
  await expect(history.locator('c2-markdown')).toHaveJSProperty('value', 'Updated at noon')
  const field = panel.getByRole('textbox', { name: 'Message' })
  // Enter in the same instant as the text, before the framework renders it: the text is sent, and does not stay in the field.
  await field.evaluate((textarea) => {
    textarea.value = 'Check **5M**'
    textarea.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }))
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }))
  })
  await expect(field).toHaveValue('')
  await expect(panel.locator('c2-markdown').last().locator('strong')).toHaveText('5M')
  await expect(messages).toHaveCount(12)
  const mine = messages.last()
  if (target === 'vue') {
    await expect(mine.locator('.info')).toContainText('Not sent')
    await mine.getByRole('button', { name: 'Try again' }).click()
    await expect(messages).toHaveCount(12)
  }
  await expect(mine.locator('.info')).toContainText('Sent')
  await mine.locator('.bubble').hover()
  await mine.getByRole('button', { name: /Edit message/ }).click()
  await mine.getByRole('textbox').fill('Revised **5M**')
  await mine.getByRole('textbox').press('Enter')
  await expect(mine.locator('c2-markdown')).toHaveJSProperty('value', 'Revised **5M**')
  await expect(mine.locator('.info')).toContainText('Edited · Sent')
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
  await expect(mine.locator('.sender')).toHaveText('Alex Morgan')
  await send.click()
  await expect(messages).toHaveCount(13)
  await expect(mine.locator('c2-line-chart canvas').first()).toBeVisible()
  await expect(mine.locator('c2-line-chart [part=legend-item]')).toHaveText(['Placed', 'Filled'])
  await expect(mine.locator('c2-line-chart')).toHaveCSS('height', '190px')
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
  await expect(mine.locator('dd')).toHaveText(['Treasury buys', '25m', '3.08%', 'Desk’s 5M · 14:49 ↗'])
  await expect(mine.locator('c2-badge')).toHaveText('✓ Filled 14:54')
  await panel.getByRole('button', { name: 'Trade example' }).click()
  await send.click()
  await expect(mine.locator('c2-badge')).toHaveText('✓ In OMS 14:54')
  await expect(mine.locator('dd')).toHaveText(['25m', '3.08%', 'Treasury', 'A-20481'])
  await mine.locator('.report').hover()
  await expect(mine.getByRole('button', { name: 'Copy message' })).toBeVisible()
  await expect(mine.getByRole('button', { name: 'Edit message', exact: true })).toHaveCount(0)
  await panel.getByRole('button', { name: 'LF example' }).click()
  await send.click()
  await mine.locator('.report').hover()
  await mine.getByRole('button', { name: 'Edit message', exact: true }).click()
  await panel.locator('c2-json-editor').getByRole('button', { name: 'Code', exact: true }).click()
  await expect(editor.locator('.cm-content')).toContainText('Treasury buys')
  await fieldJson.focus()
  await fieldJson.press('ControlOrMeta+a')
  await page.keyboard.insertText('{"type":"value","title":"Revised","value":42}')
  await panel.locator('.json-actions').getByRole('button', { name: 'Save' }).click()
  await expect(mine.locator('c2-stat')).toHaveJSProperty('value', '42')
  await expect(mine.locator('.info')).toContainText('Edited · Sent')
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
    await expect(panel.getByText('Stopped.', { exact: true })).toBeVisible()
    await expect(input).toBeFocused()
    await panel.getByRole('button', { name: 'Try again' }).click()
    await expect(panel.getByRole('heading', { name: 'Host draft' }).first()).toBeVisible()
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
  await panel.getByRole('button', { name: 'Prepare the 1.4 release brief' }).click()
  await expect(panel.locator('.agent-bubble')).toHaveText('Prepare the 1.4 release brief')
  // As wide as its text, with nothing of the template around it.
  expect(await panel.locator('.agent-bubble').evaluate((bubble) => bubble.getBoundingClientRect().height)).toBeLessThan(45)
  const publish = panel.getByRole('button', { name: 'Publish', exact: true })
  await expect(publish).toBeEnabled()
  // The brief opens beside the conversation, closes, and opens again from its card.
  const brief = panel.locator('.agent-result')
  await expect(brief).toBeVisible()
  await panel.getByRole('button', { name: 'Close the brief' }).click()
  await expect(brief).toBeHidden()
  await expect(panel.locator('.agent-file')).toBeFocused()
  await panel.locator('.agent-file').click()
  await expect(brief.getByRole('heading', { name: 'Release brief 1.4' })).toBeFocused()
  await brief.locator('c2-citation-list summary').click()
  await expect(brief.getByText('REL-21', { exact: true })).toBeVisible()
  if (target === 'astro') await expect(page.locator('.agent-workspace').last().locator('c2-chat-message')).toHaveCount(0)
  await publish.click()
  await expect(panel.getByText('Published the release brief')).toBeVisible()
  await expect(input).toBeFocused()
  await panel.getByRole('button', { name: 'New conversation' }).click()
  await input.fill('fail')
  await input.press('Enter')
  await panel.getByRole('button', { name: 'Try again' }).click()
  await panel.getByRole('button', { name: 'Decline', exact: true }).click()
  await expect(panel.getByText('Not published. The draft is still here.')).toBeVisible()
  await expect(panel.locator('c2-chat-message[align="right"]')).toHaveCount(1)
  await input.fill('fail publish')
  await input.press('Enter')
  await publish.click()
  await expect(panel.getByText('Not published. The draft is safe.')).toBeVisible()
  await publish.click()
  await expect(panel.getByText('Published the release brief')).toBeVisible()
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
              : block === 'login'
                ? '<app-login'
                : block === 'account-security'
                  ? '<app-account-security'
                  : block === 'validated-signup'
                    ? 'Create your account'
                    : block === 'notification-settings'
                      ? 'Weekly digest'
                      : 'Maya Chen',
      )
      expect(html).toContain('shadowrootmode="open"')
      // The server does not know what the page connects, so it sends no sample devices or ways to log in.
      expect(html.replace(/<style>.*?<\/style>/gs, '')).not.toMatch(/Safari on iPhone|Use a passkey/)
    }
    await page.goto('https://consumer.test/')
    // Both server-rendered islands expose controls before the client attaches their listeners.
    if (target === 'astro')
      await expect(page.locator('astro-island[client="load"]:not([ssr])')).toHaveCount(block === 'login' || block === 'account-security' ? 3 : 2)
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
    if (block === 'login' || block === 'account-security') {
      await (block === 'login' ? checkLogin : checkAccountSecurity)(page, target)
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
    if (target === 'vue') await expect(form.getByRole('switch', { name: 'Replies' })).not.toBeChecked()
    await digest.press('Space')
    const row = form.locator('.setting').last()
    if (['react', 'next', 'angular', 'svelte'].includes(target)) {
      const late = page.locator('.notification-settings').last()
      await expect(late.getByRole('switch', { name: 'Mentions' })).not.toBeChecked()
      await late.getByRole('switch', { name: 'Replies' }).press('Space')
      await expect(late.getByRole('status')).toHaveText('Replies: saved.')
      await expect(late.getByRole('switch', { name: 'Weekly digest' })).toBeChecked()
    }
    if (target === 'vue') {
      await expect(row.locator('.problem')).toBeVisible()
      await expect(digest).toBeChecked()
      await row.getByRole('button', { name: 'Try again: Weekly digest' }).press('Enter')
      await expect(digest).toBeFocused()
      await expect(row.locator('.problem')).toBeHidden()
      await expect(row.locator('.note')).toHaveText('Saved')
      await expect(row.locator('.note')).toBeHidden()
      await expect(form.getByRole('status')).toHaveText('Weekly digest: saved.')
    } else {
      // Nothing is connected, so nothing is promised.
      await expect(form.locator('.note, .problem').filter({ visible: true })).toHaveCount(0)
      await expect(form.getByRole('status')).toBeEmpty()
    }
    await expect(digest).toBeChecked()
    if (target === 'astro') {
      const islands = page.locator('astro-island[client="load"]')
      await expect(islands).toHaveCount(2)
      const second = islands.last().getByRole('switch', { name: 'Weekly digest' })
      await expect(second).not.toBeChecked()
      await second.press('Space')
      await expect(second).toBeChecked()
      await expect(digest).toBeChecked()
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

const blocks = [
  'table-integration',
  'code-walkthrough',
  'chart-from-table',
  'agent-workspace',
  'validated-signup',
  'login',
  'account-security',
  'broker-chatroom',
  'chat',
  'notification-settings',
]
// By the id in each record: an earlier address of a block (`shared-data-chat`) serves the record of the block itself.
const records = readdirSync(join(ui, 'dist/blocks'))
  .map((name) => join(ui, 'dist/blocks', name, 'react.json'))
  .filter(existsSync)
const published = new Set(records.map((file) => JSON.parse(readFileSync(file, 'utf8')).id))
const untested = [...published].filter((id) => !blocks.includes(id))
if (untested.length) throw new Error('Add the fixture of these blocks to test-blocks.mjs: ' + untested.join(', '))
let checked = 0

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  for (const block of blocks) {
    if (process.env.BLOCK && process.env.BLOCK !== block) continue
    for (const target of Object.keys(fixtures)) {
      if (block === 'table-integration' && !['react', 'vue', 'angular', 'svelte'].includes(target)) continue
      if (process.argv.length > 2 && !process.argv.slice(2).includes(target)) continue
      const dir = mkdtempSync(join(realpathSync(tmpdir()), 'c2n-block-'))
      console.log('Checking ' + block + ' ' + target)
      checked++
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
if (!checked) throw new Error('No block and target match: BLOCK=' + (process.env.BLOCK ?? '') + ' ' + process.argv.slice(2).join(' '))
