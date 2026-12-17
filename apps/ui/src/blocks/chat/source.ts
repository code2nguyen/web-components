// Server-only. Inline the local data model and keep the stylesheet beside the component.
import vanilla from './targets/vanilla.ts?raw'
import panel from './targets/panel.html?raw'
import reactTemplate from './targets/react.tsx.txt?raw'
import vueTemplate from './targets/vue.vue.txt?raw'
import angularTemplate from './targets/angular.component.ts.txt?raw'
import svelteTemplate from './targets/svelte.svelte.txt?raw'
import litTemplate from './targets/chat.ts?raw'
import astroTemplate from './targets/astro.astro.txt?raw'
import model from './model.ts?raw'
import css from './chat.css?raw'
import { packageVersion } from '../../data/package-release'
import { chat, type BlockSource, type Framework } from '../catalog'
import { frameworkFiles } from '../framework-files'
import { customize } from './export'
const targets = frameworkFiles({
  id: chat.id,
  rootClass: 'chat-panel',
  name: 'Chat',
  mount: 'mountChat',
  callback: 'onSend',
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
  customize(target.files, { history: false, timestamps: false })
  return { ...target, id: chat.id, framework, version: packageVersion }
}
