// Server-only. Inline the local data model and keep the stylesheet beside the component.
import vanilla from './targets/vanilla.ts?raw'
import panel from './targets/panel.html?raw'
import reactTemplate from './targets/react.tsx.txt?raw'
import vueTemplate from './targets/vue.vue.txt?raw'
import angularTemplate from './targets/angular.component.ts.txt?raw'
import svelteTemplate from './targets/svelte.svelte.txt?raw'
import litTemplate from './targets/notification-settings.ts?raw'
import astroTemplate from './targets/astro.astro.txt?raw'
import model from './model.ts?raw'
import css from './settings.css?raw'
import { packageVersion } from '../../data/package-release'
import { notificationSettings, type BlockSource, type Framework } from '../catalog'
import { frameworkFiles } from '../framework-files'
import { customize } from './export'
const targets = frameworkFiles({
  id: notificationSettings.id,
  name: 'NotificationSettings',
  mount: 'mountSettings',
  callback: 'onSave',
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
  customize(target.files, { mentions: false, replies: false, digest: false })
  return { ...target, id: notificationSettings.id, framework, version: packageVersion }
}
