// Server-only. Inline the local data model and keep the stylesheet beside the component.
import vanilla from './targets/vanilla.ts?raw'
import panel from './targets/panel.html?raw'
import reactTemplate from './targets/react.tsx.txt?raw'
import vueTemplate from './targets/vue.vue.txt?raw'
import angularTemplate from './targets/angular.component.ts.txt?raw'
import svelteTemplate from './targets/svelte.svelte.txt?raw'
import litTemplate from './targets/login.ts?raw'
import astroTemplate from './targets/astro.astro.txt?raw'
import model from './model.ts?raw'
import css from './login.css?raw'
import logo from './logo.svg?raw'
import passkey from './passkey.svg?raw'
import mail from './mail.svg?raw'
import password from './password.svg?raw'
import { sourceFile } from '../source'
import { packageVersion } from '../../data/package-release'
import { login, type BlockSource, type Framework } from '../catalog'
import { frameworkFiles } from '../framework-files'
import { customize } from './export'
const artwork = [
  sourceFile('logo.svg', 'Logo', 'xml', logo),
  sourceFile('passkey.svg', 'Passkey', 'xml', passkey),
  sourceFile('mail.svg', 'Mail', 'xml', mail),
  sourceFile('password.svg', 'Password', 'xml', password),
]
const targets = frameworkFiles({
  id: login.id,
  rootClass: 'login-card',
  name: 'Login',
  mount: 'mountLogin',
  callback: 'onLogin',
  model,
  css,
  panel,
  vanilla,
  reactTemplate,
  vueTemplate,
  angularTemplate,
  svelteTemplate,
  litTemplate,
  astroTemplate,
})

export function sourceFor(framework: Framework): BlockSource {
  const target = targets[framework]
  customize(target.files, { code: false, passkey: true })
  return { ...target, files: [...target.files, ...artwork], id: login.id, framework, version: packageVersion }
}
