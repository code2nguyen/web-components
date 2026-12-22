# c2n/web-components

[![npm version](https://img.shields.io/npm/v/%40c2n%2Fcomponents?label=%40c2n%2Fcomponents)](https://www.npmjs.com/package/@c2n/components)
[![Component tests](https://github.com/code2nguyen/web-components/actions/workflows/component-tests.yml/badge.svg)](https://github.com/code2nguyen/web-components/actions/workflows/component-tests.yml)
[![npm downloads](https://img.shields.io/npm/dm/%40c2n%2Fcomponents?label=downloads)](https://www.npmjs.com/package/@c2n/components)
[![skills.sh](https://skills.sh/b/code2nguyen/web-components)](https://skills.sh/code2nguyen/web-components)
[![License](https://img.shields.io/github/license/code2nguyen/web-components)](LICENSE)

**Every building block your AI needs to ship a web app.** 260+ components and 2,200+ ready-made gallery variants, built with AI and for AI. Your coding agent reads the exact API of every element over MCP and composes it into real apps, in plain HTML, React, Vue, Angular, Astro or anything that speaks the DOM.

**[Docs & live demos](https://code2nguyen.github.io/web-components/)** · [Components](https://code2nguyen.github.io/web-components/components/) · [Examples](https://code2nguyen.github.io/web-components/examples) · [Theming](https://code2nguyen.github.io/web-components/guides/theming)

## Build with an AI agent

Install the components in your application.

```bash
npm install @c2n/components
```

### Install both skills with the skills CLI

Use the [skills CLI](https://skills.sh/docs/cli) for `c2n-components` (building and theming UI) and `c2n-upgrade` (migrating an app to a newer c2n release). Run this from your project root and select your agent if prompted.

```bash
npx skills add code2nguyen/web-components --skill c2n-components --skill c2n-upgrade
```

This installs only the skills. For live component APIs, configure `@c2n/mcp` separately. Skip this command if you use the Claude Code plugin or the `@c2n/skill` installer.

### Install the skills and MCP server together

In Claude Code, install the c2n plugin.

```text
/plugin marketplace add code2nguyen/web-components
/plugin install c2n@c2n
```

For a project setup you can commit to an npm application, use the package installer. This example configures Claude Code.

```bash
npm install --save-dev @c2n/skill @c2n/mcp
npx @c2n/skill install --agent claude --mcp local
```

For Codex, use the same npm installer with its agent option:

```bash
npx @c2n/skill install --agent codex --mcp local
```

Restart the agent in that application, then give it this prompt:

```text
Use the c2n-components skill and c2n MCP server to build an account settings form
in this app. Include editable contact details, a notification preference,
validation, and an unsaved-changes warning. Inspect each component's API and
examples before writing markup, load the c2n theme once, validate the generated
markup, and run the app's build. Fix any errors before finishing.
```

See a working [Account Form](https://code2nguyen.github.io/web-components/examples/basic-form-html) and its [source](apps/examples/basic-form-html). For other agents and setup options, use the [AI tools guide](https://code2nguyen.github.io/web-components/guides/ai-tools).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/overview.dark.png">
  <img alt="A grid of c2n components: autocomplete, cascader, checkbox, code editor, color pickers, date input" src=".github/assets/overview.light.png">
</picture>

## Highlights

- **Built for AI agents**: an MCP server (`@c2n/mcp`) and a Claude Code / Codex / Copilot skill (`@c2n/skill`) give your agent machine-readable API contracts, framework bindings, composition guidance, block discovery and themes. The [documentation map](https://code2nguyen.github.io/web-components/llms.txt) also links to complete Markdown for every component and icon set.
- **260+ components, 2,200+ gallery variants**: inputs, tables, charts, maps, overlays, navigation, chat, dashboards, plus icon sets and illustrations.
- **One package, ship only what you use**: `npm install @c2n/components`, import `@c2n/components/table`; bundlers drop the rest.
- **Themed with CSS variables**: ~35 `--c2-theme--*` tokens restyle the whole app, light and dark built in.
- **Any framework**: generated React/Vue/Svelte types, an Angular forms adapter, SSR-safe elements.

## Quick start

```bash
npm install @c2n/components
```

```js
import '@c2n/components/theme.css'
import '@c2n/components/button'
import '@c2n/components/text-field'
```

```html
<form class="newsletter">
  <c2-text-field placeholder="Your email"></c2-text-field>
  <c2-button type="submit">Subscribe</c2-button>
</form>
```

Make it yours by setting a few tokens, or style one component through its own variables:

```css
:root {
  --c2-theme--color-primary: #7c3aed;
  --c2-theme--radius-md: 10px;
}

.newsletter c2-button {
  --c2-button__container--height: 44px;
}
```

React, Vue, Angular and Svelte setup: [Frameworks guide](https://code2nguyen.github.io/web-components/guides/frameworks).

## A gallery for every component

Each component ships styled variants you can copy, or open in the live studio to tweak and export.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/gallery.dark.png">
  <img alt="Card gallery: default, elevated, tinted, dark, gradient and dropzone variants" src=".github/assets/gallery.light.png" width="560">
</picture>

## Real apps

Complete [example apps](https://code2nguyen.github.io/web-components/examples) in React, Vue, Angular, Next.js and plain HTML live in [`apps/examples`](apps/examples).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/example.dark.png">
  <img alt="Trading dashboard built with c2-table, c2-select, c2-switch and c2-button in React" src=".github/assets/example.light.png">
</picture>

## Use with AI agents

[![c2n Web Components MCP server](https://mcprush.com/badge/c2n-web-components-mcp/card.svg)](https://mcprush.com/to/c2n-web-components-mcp?ref=badge)

The [AI tools guide](https://code2nguyen.github.io/web-components/guides/ai-tools) covers GitHub Copilot, Google Antigravity, MCP-only setup and troubleshooting.

## Contributing

```bash
pnpm install
pnpm run ui                                    # build everything, start the docs site
pnpm run ui:dev                                # start the docs site using existing builds
pnpm --dir packages/components/button run dev     # work on one component
pnpm test                                      # browser tests for changed components
pnpm benchmark --component table               # compare C2N Table and AG Grid
pnpm run generate                              # scaffold a new component
```

The docs site opens at [http://localhost:4321/web-components/](http://localhost:4321/web-components/). If port 4321 is busy, use the URL Astro prints in the terminal.

More in [`tests/README.md`](tests/README.md), [`benchmarks/README.md`](benchmarks/README.md) and [`CLAUDE.md`](CLAUDE.md).

## License

[MIT](LICENSE)
