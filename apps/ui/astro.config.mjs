import { defineConfig } from 'astro/config'
import { unified } from '@astrojs/markdown-remark'
import mdx from '@astrojs/mdx'
import lit from '@astrojs/lit'
import { MDXCodeBlockRemark } from './plugin/mdx-codeblock-remark.mjs'
import { MDXTableExtends } from './plugin/mdx-table-extends.mjs'
import { componentLoaders } from './plugin/component-loaders.mjs'
import { HTMLElement } from '@lit-labs/ssr-dom-shim'

// `@astrojs/lit` with its server renderer wrapped by plugin/lit-server.mjs, which keeps Astro's island bootstrap out of
// named slots. Swapping the entrypoint keeps a single Lit renderer, so `client:only` still needs no hint.
function litIntegration() {
  const integration = lit()
  const setup = integration.hooks['astro:config:setup']
  integration.hooks['astro:config:setup'] = (options) =>
    setup({
      ...options,
      addRenderer: (renderer) => options.addRenderer({ ...renderer, serverEntrypoint: new URL('./plugin/lit-server.mjs', import.meta.url) }),
    })
  return integration
}

export default defineConfig({
  site: 'https://code2nguyen.github.io',
  base: '/web-components',
  markdown: {
    processor: unified({ remarkPlugins: [MDXCodeBlockRemark, MDXTableExtends] }),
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
  ],
  scopedStyleStrategy: 'class',
  vite: {
    plugins: [
      componentLoaders(),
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
                    test: /\/packages\/umbrella\/dist\/(?:chunks\/)?(?:button|icon-button|link-button|header|navigation-menu(?:-item)?|theme-select|skip-link|shortcut|tooltip)(?:[./-])/,
                    priority: 4,
                  },
                  // The hydration shim imports Lit HTML and ReactiveElement, but must install its hook before
                  // LitElement is evaluated. Group the lower-level internals only, leaving LitElement separate.
                  { name: 'lit-internals', test: /\/(?:lit-html|@lit\/reactive-element)\//, priority: 4 },
                  { name: 'positioning', test: /\/@floating-ui\//, priority: 3 },
                  { name: 'core', test: /\/packages\/core\//, priority: 3 },
                  { name: 'editor', test: /\/(?:@codemirror|@lezer)\//, priority: 2, entriesAware: true, entriesAwareMergeThreshold: 16_384 },
                  { name: 'charts', test: /\/(?:echarts|zrender|uplot)\//, priority: 2, entriesAware: true, entriesAwareMergeThreshold: 16_384 },
                  {
                    name: 'shared-components',
                    test: /\/packages\/(?:umbrella|icons)\//,
                    minShareCount: 2,
                    entriesAware: true,
                    entriesAwareMergeThreshold: 8_192,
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
