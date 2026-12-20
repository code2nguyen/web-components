import vanilla from './targets/vanilla.ts?raw'
import panel from './targets/panel.html?raw'
import reactTemplate from './targets/react.tsx.txt?raw'
import vueTemplate from './targets/vue.vue.txt?raw'
import angularTemplate from './targets/angular.component.ts.txt?raw'
import svelteTemplate from './targets/svelte.svelte.txt?raw'
import litTemplate from './targets/chart-from-table.ts?raw'
import astroTemplate from './targets/astro.astro.txt?raw'
import model from './model.ts?raw'
import css from './chart-from-table.css?raw'
import { packageVersion } from '../../data/package-release'
import { chartFromTable, type BlockSource, type Framework } from '../catalog'
import { frameworkFiles } from '../framework-files'

const files = frameworkFiles({
  id: chartFromTable.id,
  name: 'ChartFromTable',
  mount: 'mountChartFromTable',
  callback: 'onError',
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
  return { ...files[framework], id: chartFromTable.id, framework, version: packageVersion }
}
