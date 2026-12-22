import vanilla from './targets/vanilla.ts?raw'
import panel from './targets/panel.html?raw'
import reactTemplate from './targets/react.tsx.txt?raw'
import vueTemplate from './targets/vue.vue.txt?raw'
import angularTemplate from './targets/angular.component.ts.txt?raw'
import svelteTemplate from './targets/svelte.svelte.txt?raw'
import litTemplate from './targets/agent-workspace.ts?raw'
import astroTemplate from './targets/astro.astro.txt?raw'
import model from './model.ts?raw'
import css from './agent-workspace.css?raw'
import { packageVersion } from '../../data/package-release'
import { agentWorkspace, type BlockSource, type Framework } from '../catalog'
import { frameworkFiles } from '../framework-files'

const files = frameworkFiles({
  id: agentWorkspace.id,
  rootClass: 'agent-host',
  name: 'AgentWorkspace',
  mount: 'mountAgentWorkspace',
  callback: 'onAction',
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
  const target = files[framework]
  return {
    ...target,
    setup: target.setup + ' Install Markdown and syntax highlighting with npm install marked shiki.',
    id: agentWorkspace.id,
    framework,
    version: packageVersion,
    ...(framework === 'html'
      ? {
          setup: 'Install lit@3.3.3, marked and shiki alongside c2n. Paste the HTML into a Vite entry and keep the module and stylesheet beside it.',
          usage: `// Replace the final automatic mount in agent-workspace.js.\nconst workspace = mountAgentWorkspace(document.querySelector('.agent-host'), { onAction })\nworkspace.setState(state)\n// Call workspace.cleanup() when removing the section.`,
        }
      : {}),
  }
}
