// Server-only. Inline the local data model and keep the stylesheet beside the component.
import vanilla from './targets/vanilla.ts?raw'
import panel from './targets/panel.html?raw'
import reactTemplate from './targets/react.tsx.txt?raw'
import vueTemplate from './targets/vue.vue.txt?raw'
import angularTemplate from './targets/angular.component.ts.txt?raw'
import svelteTemplate from './targets/svelte.svelte.txt?raw'
import litTemplate from './targets/broker-chatroom.ts?raw'
import astroTemplate from './targets/astro.astro.txt?raw'
import model from './model.ts?raw'
import css from './broker-chatroom.css?raw'
import { packageVersion } from '../../data/package-release'
import { brokerChatroom, type BlockSource, type Framework } from '../catalog'
import { frameworkFiles } from '../framework-files'
import { customize } from './export'
const targets = frameworkFiles({
  id: brokerChatroom.id,
  rootClass: 'broker-chatroom',
  name: 'BrokerChatroom',
  mount: 'mountBrokerChatroom',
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

export const installCommand =
  'npm install marked uplot @codemirror/state @codemirror/view @codemirror/commands @codemirror/language @codemirror/autocomplete @codemirror/search @lezer/highlight @codemirror/lang-json'

export function sourceFor(framework: Framework): BlockSource {
  const target = targets[framework]
  customize(target.files, { history: false, timestamps: false, leftOnly: true })
  return {
    ...target,
    setup: target.setup + ' Install the Markdown, chart and JSON editor dependencies with ' + installCommand,
    id: brokerChatroom.id,
    framework,
    version: packageVersion,
  }
}
