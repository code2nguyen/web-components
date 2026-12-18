// Server-only. Inline the local data model and keep the stylesheet beside the component.
import vanilla from './targets/vanilla.ts?raw'
import panel from './targets/panel.html?raw'
import reactTemplate from './targets/react.tsx.txt?raw'
import vueTemplate from './targets/vue.vue.txt?raw'
import angularTemplate from './targets/angular.component.ts.txt?raw'
import svelteTemplate from './targets/svelte.svelte.txt?raw'
import litTemplate from './targets/validated-signup.ts?raw'
import astroTemplate from './targets/astro.astro.txt?raw'
import model from './model.ts?raw'
import css from './signup.css?raw'
import logo from './logo.svg?raw'
import route from './route.svg?raw'
import ready from './ready.svg?raw'
import { sourceFile } from '../source'
import { packageVersion } from '../../data/package-release'
import { validatedSignup, type BlockSource, type Framework } from '../catalog'
import { frameworkFiles } from '../framework-files'
import { customize } from './export'
const artwork = [
  sourceFile('logo.svg', 'Logo', 'xml', logo),
  sourceFile('route.svg', 'Illustration', 'xml', route),
  sourceFile('ready.svg', 'Success', 'xml', ready),
]
const targets = frameworkFiles({
  id: validatedSignup.id,
  name: 'ValidatedSignup',
  mount: 'mountSignup',
  callback: 'onSignup',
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
  customize(target.files, 'blur')
  return { ...target, files: [...target.files, ...artwork], id: validatedSignup.id, framework, version: packageVersion }
}
