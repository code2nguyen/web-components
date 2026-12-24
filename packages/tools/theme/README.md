# @c2n/theme

Design tokens for the `@c2n/*` web components, plus a **generated base theme** that maps every component CSS variable onto them.

Components are themed through their own CSS custom properties (`--c2-button__container--background-color`, …, about 700 in total). `@c2n/theme` adds a convenience layer on top: ~35 shared tokens named `--c2-theme--<name>`. The base theme sets each component variable to `var(--c2-theme--<token>, <component default>)` at `:root`, so an application only has to define the tokens. Any component variable you set yourself still wins.

```bash
npm install @c2n/theme
```

```ts
import '@c2n/theme/theme.css' // tokens + base theme
```

```css
/* Your app: override a few tokens, every component follows. */
:root {
  --c2-theme--color-primary: #7c3aed;
  --c2-theme--radius-md: 10px;
  --c2-theme--font-family: 'Inter', system-ui, sans-serif;
}
```

## Files

| Export                             | Content                                                                                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@c2n/theme/theme.css`             | `tokens.css` + `base.css`                                                                                                                                          |
| `@c2n/theme/tokens.css`            | Token defaults: light on `:root`, dark under `[data-theme='dark']` / `.c2-dark` and as the `prefers-color-scheme: dark` fallback                                   |
| `@c2n/theme/base.css`              | `--c2-<component>…: var(--c2-theme--…, <default>)` for every mapped component variable. Use it alone if your app already defines the tokens                        |
| `@c2n/theme/subtree.css`           | Optional: the variables of `base.css` that change between light and dark, again, for a part of the page with its own `data-theme` / `c2-dark` / `c2-light`         |
| `@c2n/theme/components/<name>.css` | The same base mappings for one component package. Import only the packages your app uses to reduce CSS size                                                        |
| `@c2n/theme/tailwind.css`          | Optional Tailwind v4 utilities for the tokens: `bg-c2-primary`, `text-c2-on-surface`, `rounded-c2-lg`, `shadow-c2-md`. Import it after `tailwindcss` and the theme |
| `@c2n/theme/tokens.js`             | The token table as TypeScript (`tokens`, `TokenDef`)                                                                                                               |
| `@c2n/theme/tokens.json`           | Tokens + the `component variable → token` mapping                                                                                                                  |
| `@c2n/theme/report.json`           | Coverage per package and the list of variables left unmapped                                                                                                       |

## Smaller app bundles

The full `theme.css` includes mappings for every component package. For an app using a few components, import the tokens and only those packages' base mappings instead:

```css
@import '@c2n/theme/tokens.css';
@import '@c2n/theme/components/button.css';
@import '@c2n/theme/components/text-field.css';
@import '@c2n/theme/components/textarea.css';
@import '@c2n/theme/components/switch.css';
```

Install `@c2n/theme` as a direct dependency when using these imports. Add a mapping file when you add a component package. Each file also includes mappings for component packages it uses internally, so composite components keep the full theme's appearance and dark-mode behaviour. This only reduces CSS; component JavaScript is unchanged.

## Dark mode

Set `data-theme="dark"` (or the `c2-dark` class) on `<html>`; without it the OS preference applies, and `data-theme="light"` / `c2-light` keeps the page light.

For a theme on one part of a page, also import `@c2n/theme/subtree.css` after the theme, and set `data-theme` or the class on an element around that part, not on a component itself. `base.css` sets the component variables on `:root`, so without `subtree.css` the components inside keep the root's colours. The theme sets its tokens and the component variables again on that part, so values of yours on `:root` do not reach inside it: set them there too (`:root, [data-theme='light'], .c2-light { --c2-theme--color-primary: … }`).

## Cascade layer

`tokens.css` and `base.css` put every rule in the `c2n-theme` [cascade layer](https://developer.mozilla.org/docs/Web/CSS/@layer). An unlayered rule beats a layered one whatever its specificity or source order, so a plain `:root { --c2-theme--color-primary: … }` overrides the token in light mode, under `data-theme="dark"` and under the OS dark fallback alike, and so does a component variable you set yourself. If your app puts its own styles in layers, declare `c2n-theme` first, in a `@layer` statement before any import, so it stays the lowest: `@layer c2n-theme, base, components;`. A layered framework imported before the theme otherwise leaves `c2n-theme` on top of its layers.

## Layers

1. **Tokens** — `--c2-theme--*`, set by the app.
2. **Base theme** — generated mapping, ships here.
3. **Component variables** — `--c2-<component>__<part>[__<state>]--<property>`, the fine-grained escape hatch.
4. **App variant components** — repeated looks wrapped in your own components (see the docs site guide).

## Development

`pnpm exec turbo run build --filter=@c2n/theme` builds every component first, then compiles `src/tokens.ts` and runs `scripts/theme-generator`, which reads every `@c2n/*/custom-elements.json`, classifies each documented CSS variable (`scripts/theme-generator/classify.ts`, exceptions in `overrides.ts`) and writes `dist/`. The build depends on every component build so the manifests are fresh; the console prints a coverage table and `dist/report.json` lists what stayed unmapped and why.

A component may document a shorthand variable behind its per-side ones (`--c2-details--border` behind `--c2-details--border-top` and the other three, compiled as `var(--c2-details--border-top, var(--c2-details--border, …))`). The generator reads those fallbacks from the package's built `dist/` and, when a per-side variable maps to exactly the value its shorthand maps to, writes only the shorthand to `base.css` (`scripts/theme-generator/shorthands.ts`): writing the sides would make the shorthand unreachable under the theme. A per-side variable you set still wins; `dist/report.json` lists the omitted sides under `coveredByShorthand`. `pnpm --dir packages/tools/theme test` runs the generator's unit tests.

`pnpm --dir packages/tools/theme run dev` opens a Vite harness (`index.html`) with themed components, a dark-mode toggle and token overrides.
