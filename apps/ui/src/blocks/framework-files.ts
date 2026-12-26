import ts from 'typescript'
import { sourceFile } from './source'
import ui from '../../package.json'
import react from '../../../examples/trading-dashboard-react/package.json'
import next from '../../../examples/log-lens-nextjs/package.json'
import vue from '../../../examples/support-inbox-vue/package.json'
import angular from '../../../examples/orders-admin-angular/package.json'
import svelte from '../../../examples/close-workbench-sveltekit/package.json'

const indent = (s: string, n = 2) =>
  s
    .trim()
    .split('\n')
    .map((line) => line && ' '.repeat(n) + line)
    .join('\n')

// Turn the block’s local templates into standalone files for each consumer.
export function frameworkFiles({
  id,
  rootClass = id,
  name,
  mount,
  callback,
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
}: {
  id: string
  rootClass?: string
  name: string
  mount: string
  callback: string
  model: string
  css: string
  panel: string
  vanilla: string
  reactTemplate: string
  vueTemplate: string
  angularTemplate: string
  svelteTemplate: string
  litTemplate: string
  astroTemplate: string
}) {
  const definitions = model.replace(/^export /gm, '')
  const modelImport = /^import\s*\{[^}]*\}\s+from '\.\.\/model'\n/m
  const imports = litTemplate.match(/^import '@c2n\/components\/[^']+'$/gm)?.join('\n') ?? ''
  function component(filename: string, language: string, template: string) {
    const source = template.replace(/^( *)\/\* model \*\//m, (_, space) => indent(imports + '\n\n' + definitions, space.length))
    return sourceFile(filename, 'Component', language, source)
  }

  const styles = sourceFile(`${id}.css`, 'Styles', 'css', css)
  // A new Angular project stops the build at a component stylesheet over 8kB.
  const styleSize = Math.ceil(css.length / 1000)
  const angularBudget = styleSize > 8 ? ` In angular.json, raise maximumError of the anyComponentStyle budget to ${styleSize}kB.` : ''
  const litSource = litTemplate
    .replace(modelImport, '')
    .replace(/import styles from '\.\.\/[\w-]+\.css\?inline'/, () => `import styles from './${id}.css?inline'\n\n` + definitions.trim())
  const island = sourceFile(`${id}.ts`, 'Island', 'typescript', litSource)

  const client = ts.transpileModule(vanilla.replace(modelImport, () => definitions + '\n').replace(/^export /gm, ''), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText

  return {
    html: {
      fixture: 'HTML with Vite',
      files: [
        sourceFile(
          `${id}.html`,
          'Markup',
          'html',
          `<link rel="stylesheet" href="./${id}.css">
<section class="${rootClass}">
${indent(panel)}
</section>
<script type="module" src="./${id}.js"></script>`,
        ),
        sourceFile(
          `${id}.js`,
          'Script',
          'javascript',
          `${client}
document.querySelectorAll('.${rootClass}').forEach(root => ${mount}(root))`,
        ),
        styles,
      ],
      setup: 'Paste the markup into a Vite HTML entry. The module registers the elements and mounts every matching section once.',
      usageLanguage: 'javascript',
      usage: `// Replace the final mount call in ${id}.js to connect your service.
const root = document.querySelector('.${rootClass}')
const cleanup = ${mount}(root, { initial, ${callback} })
// Call cleanup() when removing the section.`,
    },
    react: {
      fixture: `React ${react.dependencies.react} and Next.js ${next.dependencies.next}`,
      files: [component(`${name}.tsx`, 'tsx', reactTemplate), styles],
      setup: `Use React 19. In Next.js, pass the ${callback} callback from a client component. The component registers JSX types through the React entry.`,
      usageLanguage: 'tsx',
      usage: `import ${name} from './${name}'

<${name} />`,
    },
    vue: {
      fixture: `Vue ${vue.dependencies.vue}`,
      files: [component(`${name}.vue`, 'vue', vueTemplate), styles],
      setup: "Use Vue 3. In the Vue Vite plugin set template.compilerOptions.isCustomElement to tag => tag.startsWith('c2-').",
      usageLanguage: 'vue',
      usage: `<script setup lang="ts">
import ${name} from './${name}.vue'
</script>

<template><${name} /></template>`,
    },
    angular: {
      fixture: `Angular ${angular.dependencies['@angular/core']}`,
      files: [component(`${id}.component.ts`, 'typescript', angularTemplate), styles],
      setup: `Add ${name}Component to the parent component imports. In styles.css use @import "@c2n/components/theme.css".${angularBudget}`,
      usageLanguage: 'typescript',
      usage: `import { Component } from '@angular/core'
import { ${name}Component } from './${id}.component'

@Component({
  selector: 'app-example',
  imports: [${name}Component],
  template: '<app-${id} />',
})
export class ExampleComponent {}`,
    },
    svelte: {
      fixture: `Svelte ${svelte.devDependencies.svelte} and SvelteKit ${svelte.devDependencies['@sveltejs/kit']}`,
      files: [component(`${name}.svelte`, 'svelte', svelteTemplate), styles],
      setup: `Use Svelte 5. Pass initial data and an ${callback} callback as props.`,
      usageLanguage: 'svelte',
      usage: `<script lang="ts">
import ${name} from './${name}.svelte'
</script>

<${name} />`,
    },
    lit: {
      fixture: `Lit ${ui.dependencies.lit} with Vite`,
      files: [{ ...island, label: 'Component' }, styles],
      setup: `Use Lit 3 with Vite and include vite/client types for the CSS import. Import the file once to register the local app-${id} element.`,
      usageLanguage: 'typescript',
      usage: `import { html } from 'lit'
import './${id}'

html\`<app-${id}></app-${id}>\``,
    },
    astro: {
      fixture: `Astro ${ui.dependencies.astro} with @astrojs/lit ${ui.dependencies['@astrojs/lit']}`,
      files: [sourceFile(`${name}.astro`, 'Component', 'astro', astroTemplate), island, styles],
      setup: `Install lit and @astrojs/lit. Add lit() from @astrojs/lit to integrations in astro.config.mjs. Pass initial data as a prop. Define ${callback} in the island module because Astro cannot serialize functions.`,
      usageLanguage: 'astro',
      usage: `---
import ${name} from './${name}.astro'
---

<${name} />`,
    },
  }
}
