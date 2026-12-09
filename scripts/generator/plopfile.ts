import type { ActionConfig, NodePlopAPI } from 'plop'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { insertIntoJson, insertIntoText, registries, writeFormatted } from './sorted-lists.js'

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const { version: packageVersion } = JSON.parse(readFileSync(resolve(repositoryRoot, 'package.json'), 'utf8')) as { version: string }

type Registry = keyof typeof registries
type RegisterConfig = { registry: Registry; template?: string; key?: string; value?: unknown }
// plop types its built-in actions only; a custom type rides on the base config.
const register = (config: RegisterConfig) => ({ type: 'register', ...config }) as ActionConfig

export default function (plop: NodePlopAPI) {
  // Adds an entry to one of the registries every new component joins, at its alphabetical place, so two component PRs
  // open at once touch different lines (see sorted-lists.ts). `template` is the line of a source list or the string of
  // a JSON array; a JSON object such as `dependencies` takes `key` and `value` instead.
  plop.setActionType('register', async (answers, config) => {
    const { registry, template, key, value } = config as unknown as RegisterConfig
    const target = registries[registry]
    const file = resolve(repositoryRoot, target.file)
    const text = readFileSync(file, 'utf8')
    const render = (source: string) => plop.renderString(source, answers)
    const next =
      'list' in target
        ? insertIntoText(text, target.list, render(template!))
        : insertIntoJson(text, target.path, key === undefined ? render(template!) : [render(key), value])
    await writeFormatted(file, next)
    return `${target.file}: ${registry}`
  })

  plop.setGenerator('example', {
    description: 'generate a plain HTML example application',
    prompts: [
      { type: 'input', name: 'name', message: 'example id (ex: market-overview):' },
      { type: 'input', name: 'title', message: 'display title:' },
      { type: 'input', name: 'description', message: 'description:' },
    ],
    actions: [
      {
        type: 'addMany',
        destination: '../../apps/examples/{{dashCase name}}',
        base: 'files/example',
        templateFiles: 'files/example/**/*.*',
        skipIfExists: true,
      },
      // The docs site copies every example's build, so its build runs after the new example's.
      register({ registry: 'examplesBuild', template: '@c2n/example-{{ dashCase name }}#build' }),
    ],
  })

  plop.setGenerator('wc', {
    description: 'generate web component',
    prompts: [
      {
        type: 'input',
        name: 'name',
        message: 'wc name(ex: Status Panel):',
      },
    ],
    actions: function (data) {
      const templateData = data as Record<string, unknown>
      templateData.packageVersion = packageVersion
      const actions = [
        register({ registry: 'manifestImports', template: "import {{ camelCase name }} from '@c2n/{{ dashCase name }}/custom-elements.json'" }),
        register({ registry: 'normalizedManifests', template: '    {{ camelCase name }},' }),
        // pnpm links only declared dependencies: without this `pnpm run ui:build`
        // fails on a clean install with "failed to resolve import @c2n/<name>/custom-elements.json".
        register({ registry: 'uiDependencies', key: '@c2n/{{ dashCase name }}', value: 'workspace:*' }),
        // `build:tools` writes the same entry when it regenerates the umbrella, but only after the `pnpm install`
        // that follows this generator, which left the committed lockfile without it and `pnpm install --frozen-lockfile` rejecting it.
        register({ registry: 'umbrellaDevDependencies', key: '@c2n/{{ dashCase name }}', value: 'workspace:*' }),
        // Registers the element for pages that render markup as plain HTML instead of hydrating islands.
        register({ registry: 'componentModules', template: "import '@c2n/components/{{ dashCase name }}'" }),
        // Quoted because a dash-cased id is not a bare identifier; prettier drops the quotes when it can.
        register({ registry: 'componentPreviews', template: "  '{{ dashCase name }}': `<c2-{{ dashCase name }}>Content</c2-{{ dashCase name }}>`," }),
        {
          type: 'add',
          path: '../../apps/ui/src/content/gallery/{{dashCase name}}.mdx',
          templateFile: 'files/gallery-doc.mdx.hbs',
          skipIfExists: true,
        },
      ]
      return [
        ...actions,
        {
          type: 'addMany',
          destination: '../../packages/components/{{dashCase name}}',
          base: 'files/wc',
          templateFiles: 'files/wc/**/*.*',
          skipIfExists: true,
        },
        {
          type: 'addMany',
          destination: '../../packages/components/{{dashCase name}}/test',
          base: 'files/wc-test',
          templateFiles: 'files/wc-test/**/*.*',
          skipIfExists: true,
        },
        {
          type: 'add',
          path: '../../apps/ui/src/content/components/{{dashCase name}}.mdx',
          templateFile: 'files/demo-doc.mdx.hbs',
          skipIfExists: true,
        },

        // @c2n/theme reads every component manifest, so its build must run after the new component's build. The root
        // `build` picks the new package up by its directory (`--filter=./packages/components/*`).
        register({ registry: 'themeBuild', template: '@c2n/{{ dashCase name }}#build' }),
      ]
    },
  })
}
