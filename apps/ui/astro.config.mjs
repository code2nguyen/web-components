import { defineConfig } from 'astro/config'
import { unified } from '@astrojs/markdown-remark'
import mdx from '@astrojs/mdx'
import lit from '@astrojs/lit'
import { MDXCodeBlockRemark } from './plugin/mdx-codeblock-remark.mjs'
import { DocsPageOrder, WholeCode } from './plugin/docs-page-order.mjs'
import { DocsTopics, GalleryCards, When } from './plugin/docs-topics.mjs'
import { MDXTableExtends } from './plugin/mdx-table-extends.mjs'
import { componentLoaders } from './plugin/component-loaders.mjs'
import { componentTheme, pageThemes } from './plugin/component-theme.mjs'
import { HTMLElement } from '@lit-labs/ssr-dom-shim'

// `@astrojs/lit` with its server renderer wrapped by plugin/lit-server.mjs, which keeps Astro's island bootstrap out of
// named slots. Swapping the entrypoint keeps a single Lit renderer, so `client:only` still needs no hint.
// The hydration support also goes into the script that runs before the others on every page. Lit asks for it once, when
// LitElement loads, and here the site's own scripts load that too: only the islands wait for it (`before-hydration`). When
// it lost that race, each server-rendered element drew itself a second time (test/hydration-order.spec.ts).
function litIntegration() {
  const integration = lit()
  const setup = integration.hooks['astro:config:setup']
  integration.hooks['astro:config:setup'] = (options) => {
    options.injectScript('page', `import '@astrojs/lit/hydration-support.js'`)
    return setup({
      ...options,
      addRenderer: (renderer) => options.addRenderer({ ...renderer, serverEntrypoint: new URL('./plugin/lit-server.mjs', import.meta.url) }),
    })
  }
  return integration
}

export default defineConfig({
  site: 'https://code2nguyen.github.io',
  base: '/web-components',
  markdown: {
    processor: unified({ remarkPlugins: [DocsPageOrder, DocsTopics, WholeCode, MDXCodeBlockRemark, GalleryCards, MDXTableExtends], recmaPlugins: [When] }),
  },
  integrations: [
    {
      name: 'fix:lit',
      hooks: {
        'astro:config:setup': () => {
          if (!globalThis.HTMLElement) globalThis.HTMLElement = HTMLElement
        },
      },
    },
    mdx(),
    litIntegration(),
    pageThemes(),
  ],
  scopedStyleStrategy: 'class',
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  vite: {
    plugins: [
      componentLoaders(),
      componentTheme(),
      {
        name: 'docs-client-chunking',
        applyToEnvironment: (environment) => environment.name === 'client',
        // Astro's island entry exports remain available; allowing additional exports lets Rolldown group modules
        // without recursively pulling in their dependencies (especially Lit's hydration support).
        options: (options) => ({ ...options, preserveEntrySignatures: 'allow-extension' }),
      },
    ],
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              // Lit's hydration support must run before LitElement evaluates. Leave those runtime modules to
              // Astro's automatic chunking and preserve the execution order of manually grouped dependencies.
              strictExecutionOrder: true,
              codeSplitting: {
                includeDependenciesRecursively: false,
                groups: [
                  // These are used together in the site header and controls across nearly every route.
                  {
                    name: 'site-chrome',
                    test: /(?:\/packages\/umbrella\/dist\/(?:chunks\/)?|virtual:c2n-theme\/)(?:button|icon-button|link-button|header|navigation-menu(?:-item)?|theme-select|skip-link|shortcut|tooltip|overlay)(?:$|\.js$|-[A-Za-z0-9_]{8}\.js$)/,
                    priority: 4,
                  },
                  {
                    name: 'docs-tree',
                    test: /(?:\/packages\/umbrella\/dist\/(?:chunks\/)?|virtual:c2n-theme\/)(?:tree(?:-item)?)(?:$|\.js$|-[A-Za-z0-9_]{8}\.js$)/,
                    priority: 4,
                  },
                  {
                    name: 'site-icons',
                    test: /\/packages\/icons\/(?:feather-icons|phosphor-icons)\/dist\/(?:icons\/(?:arrow-left|arrow-right|check|chevron-down|chevron-right|code|copy|rotate-ccw|search|sliders|sun|github|layers|x|discord-logo|refresh-cw|external-link|moon|package)\.js|chunks\/(?:feather-icon|phosphor-icon|decorate)-[\w-]+\.js)$/,
                    priority: 4,
                  },
                  // The hydration shim imports Lit HTML and ReactiveElement, but must install its hook before
                  // LitElement is evaluated. Group the lower-level internals only, leaving LitElement separate.
                  { name: 'lit-internals', test: /\/(?:lit-html|@lit\/reactive-element|lit\/directives|lit\/decorators)\//, priority: 4 },
                  { name: 'lit-context', test: /\/@lit\/context\//, priority: 3 },
                  { name: 'positioning', test: /\/@floating-ui\//, priority: 3 },
                  {
                    name: 'core',
                    test: /\/packages\/core\/dist\/(?:dom-helper|lit-helper|element-helper|css-helper|localize|locale-helper|shortcut-helper|event-helper|live-region|submit-attempt|data-helper)\.js$/,
                    priority: 3,
                  },
                  { name: 'editor', test: /\/(?:@codemirror|@lezer)\//, priority: 2, entriesAware: true, entriesAwareMergeThreshold: 16_384 },
                  { name: 'charts', test: /\/(?:echarts|zrender|uplot)\//, priority: 2, entriesAware: true, entriesAwareMergeThreshold: 16_384 },
                  // Keep the homepage previews separate from heavier consumers like the color picker
                  // and log viewer. Merging their shared dependencies pulls those consumers into the first load.
                  {
                    name: 'preview-controls',
                    test: /(?:\/packages\/umbrella\/dist\/(?:chunks\/)?|virtual:c2n-theme\/)(?:slider|steps?|switch|checkbox(?:-group)?|text-field(?:-clear)?|kbd)(?:$|(?:-[\w-]{8}){0,2}\.js$)/,
                    entriesAware: true,
                    // Fold small registration shims into their nearest preview chunk without combining the larger controls.
                    entriesAwareMergeThreshold: 2_048,
                    priority: 4,
                  },
                  // The table is large: kept in chunks of its own, so that no small part shared with the homepage is folded
                  // into one of them and takes the whole table along.
                  {
                    name: 'table-engine',
                    test: /\/packages\/umbrella\/dist\/(?:chunks\/|table\/)?table(?:-column)?(?:$|(?:-[\w-]{8}){0,2}\.js$)/,
                    priority: 4,
                  },
                  {
                    name: 'table-groups',
                    test: /\/packages\/umbrella\/dist\/(?:chunks\/|table\/)?group-table(?:$|(?:-[\w-]{8}){0,2}\.js$)/,
                    priority: 4,
                  },
                  // The same for the JSON form and the JSON editor, which bring the date, tag and choice fields along.
                  {
                    name: 'json-form',
                    test: /(?:\/packages\/umbrella\/dist\/(?:chunks\/|json-form\/)?|virtual:c2n-theme\/)json-(?:form|field)(?:$|(?:-[\w-]{8}){0,2}\.js$)/,
                    priority: 4,
                  },
                  {
                    name: 'json-editor',
                    test: /(?:\/packages\/umbrella\/dist\/(?:chunks\/)?|virtual:c2n-theme\/)json-editor(?:$|(?:-[\w-]{8}){0,2}\.js$)/,
                    priority: 4,
                  },
                  {
                    name: 'shared-components',
                    test: /\/packages\/umbrella\/|virtual:c2n-theme\//,
                    minShareCount: 2,
                    entriesAware: true,
                    entriesAwareMergeThreshold: 6_144,
                    maxSize: 131_072,
                  },
                ],
              },
            },
          },
        },
      },
    },
  },
})
