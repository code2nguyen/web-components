import vanilla from './targets/vanilla.ts?raw'
import panel from './targets/panel.html?raw'
import reactTemplate from './targets/react.tsx.txt?raw'
import vueTemplate from './targets/vue.vue.txt?raw'
import angularTemplate from './targets/angular.component.ts.txt?raw'
import svelteTemplate from './targets/svelte.svelte.txt?raw'
import litTemplate from './targets/code-walkthrough.ts?raw'
import astroTemplate from './targets/astro.astro.txt?raw'
import model from './model.ts?raw'
import css from './code-walkthrough.css?raw'
import { packageVersion } from '../../data/package-release'
import { codeWalkthrough, type BlockSource, type Framework } from '../catalog'
import { frameworkFiles } from '../framework-files'

const files = frameworkFiles({
  id: codeWalkthrough.id,
  name: 'CodeWalkthrough',
  mount: 'mountCodeWalkthrough',
  callback: 'onStepChange',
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
// The oldest versions with the APIs these files use: useId, $props.id and viewChild.
const versions: Partial<Record<Framework, string>> = {
  vue: 'This block needs Vue 3.5 or later.',
  svelte: 'This block needs Svelte 5.20 or later.',
  angular: 'This block needs Angular 17.3 or later.',
}
export function sourceFor(framework: Framework): BlockSource {
  const setup = [files[framework].setup, versions[framework], 'Install syntax highlighting with npm install shiki.'].filter(Boolean).join(' ')
  return { ...files[framework], setup, id: codeWalkthrough.id, framework, version: packageVersion }
}
