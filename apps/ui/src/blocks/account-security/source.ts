// Server-only. Inline the local data model and keep the stylesheet beside the component.
import vanilla from './targets/vanilla.ts?raw'
import panel from './targets/panel.html?raw'
import reactTemplate from './targets/react.tsx.txt?raw'
import vueTemplate from './targets/vue.vue.txt?raw'
import angularTemplate from './targets/angular.component.ts.txt?raw'
import svelteTemplate from './targets/svelte.svelte.txt?raw'
import litTemplate from './targets/account-security.ts?raw'
import astroTemplate from './targets/astro.astro.txt?raw'
import model from './model.ts?raw'
import css from './account-security.css?raw'
import passkey from './passkey.svg?raw'
import computer from './computer.svg?raw'
import phone from './phone.svg?raw'
import { sourceFile } from '../source'
import { packageVersion } from '../../data/package-release'
import { accountSecurity, type BlockSource, type Framework } from '../catalog'
import { frameworkFiles } from '../framework-files'

const artwork = [
  sourceFile('passkey.svg', 'Passkey', 'xml', passkey),
  sourceFile('computer.svg', 'Computer', 'xml', computer),
  sourceFile('phone.svg', 'Phone', 'xml', phone),
]
const targets = frameworkFiles({
  id: accountSecurity.id,
  name: 'AccountSecurity',
  mount: 'mountAccountSecurity',
  callback: 'onLogOut',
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
  return { ...target, files: [...target.files, ...artwork], id: accountSecurity.id, framework, version: packageVersion }
}
