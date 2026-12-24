# Theming c2n components

## Layers

1. **Tokens** `--c2-theme--<name>` (from `@c2n/components/tokens.css`, ~35 of them). Set by the application.
2. **Base theme** `@c2n/components/base.css`: `--c2-<component>__<part>--<prop>: var(--c2-theme--<token>, <component default>)` on `:root`/`:host` for every mapped component variable. Generated from the component manifests.
3. **Component variables** `--c2-<component>__<part>[__<state>]--<property>`: the fine-grained escape hatch. Set on an element, a class or any ancestor; they always win over the base theme.
4. **Variant components** built from 2 and 3.

## Install

```ts
import '@c2n/components/theme.css' // tokens + base theme, once
```

```css
:root {
  --c2-theme--color-primary: #7c3aed;
  --c2-theme--color-primary-hover: #6d28d9;
  --c2-theme--radius-md: 10px;
  --c2-theme--font-family: 'Inter', system-ui, sans-serif;
}
```

## Bring your own tokens

```css
@import '@c2n/components/base.css';
:root {
  --c2-theme--color-primary: var(--brand-600);
  --c2-theme--color-on-primary: var(--brand-on-600);
  --c2-theme--color-surface: var(--surface);
  --c2-theme--color-on-surface: var(--text);
  --c2-theme--color-outline: var(--border);
  --c2-theme--radius-md: var(--radius);
  --c2-theme--font-family: var(--font-sans);
  --c2-theme--focus-ring: 2px solid var(--brand-600);
}
```

Dark mode then follows the app's own switch because the bridged values flip.

## Dark mode with the shipped tokens

`tokens.css` sets light values on `:root` and dark values under `[data-theme='dark']` and `.c2-dark`, with `prefers-color-scheme: dark` as the fallback when no `data-theme` attribute is present. Set `data-theme` or the class on `<html>`; `light` keeps the page light whatever the OS prefers. For a dark or light part of a page (or `data-theme` on `<body>`), also import `@c2n/components/subtree.css` after the theme, and set `data-theme` or the class on a wrapper, not on a component: `base.css` sets the component variables on `:root`, so without it the components in that part keep the root's colours. Tokens and component variables the app sets on `:root` do not reach inside such a part (a brand colour goes back to the default blue): set them there too (`:root, [data-theme='light'], .c2-light { --c2-theme--color-primary: … }`).

Both `tokens.css` and `base.css` sit in the `c2n-theme` cascade layer, so an unlayered override always wins: set a token once on `:root` and it holds in light mode, under `[data-theme='dark']` and under the OS dark fallback; to give it a different dark value, set it again under your dark selector. Do not raise specificity to beat the theme. An app that layers its own CSS declares `c2n-theme` first, in a `@layer` statement before any import (`@layer c2n-theme, base, components;`); otherwise a layered framework imported before the theme leaves `c2n-theme` on top.

**Tailwind v4**: import `@c2n/components/tailwind.css` after `tailwindcss` and the theme, with `@layer c2n-theme, theme, base, components, utilities;` first. The app's own markup then uses the tokens as utilities, all with a `c2-` prefix: `bg-c2-primary`, `text-c2-on-surface-variant`, `border-c2-outline`, `rounded-c2-lg`, `shadow-c2-md`, `text-c2-sm`. They follow dark mode without `dark:`. A utility class never reaches inside a component: set its `--c2-*` variables or use `::part()`.

## Token groups

- Colour roles: `color-primary`, `color-primary-hover`, `color-primary-active`, `color-on-primary`, `color-primary-container`, `color-surface`, `color-surface-container-low`, `color-surface-container`, `color-on-surface`, `color-on-surface-variant`, `color-on-surface-variant-strong` (secondary text that must pass AA on a container surface), `color-outline`, `color-outline-variant`, `color-outline-strong`, `color-error`, `color-success`, `color-warning` (status text an app draws itself, with dark values like `color-error`), `color-scrim`, `color-inverse-surface`, `color-on-inverse-surface`, and the dark-block roles that do not flip with the theme: `color-dark-surface`, `color-dark-surface-container`, `color-on-dark-surface`, `color-on-dark-surface-variant`, `color-dark-outline`. `color-on-fill` is the text on a saturated fill other than the primary (a danger button, a coloured event) and does not flip either.
- Typography: `font-family` (unset by default: components inherit the page font), `font-size-sm|md`, `font-weight-medium|semibold`.
- Shape: `radius-sm|md|lg|xl|full`.
- Borders: `border-width`, `border` (composite: the whole resting border shorthand; falls back to `border-width solid color-outline`).
- Interaction: `focus-ring` (outline shorthand), `disabled-opacity`, `motion-scale` (multiplies every duration; `0` disables motion).
- Elevation: `shadow-sm`, `shadow-md`, `shadow-lg`.

Composite tokens wrap their primitives: `var(--c2-theme--border, var(--c2-theme--border-width, 1px) solid var(--c2-theme--color-outline, #bcbcc6))`, so set the shorthand or just the colour.

## What the base theme does not cover

Sizes, paddings, gaps, identity colours (avatar fallbacks), status colours, the code viewer's syntax theme, and variables without a default (they inherit). Use component variables or a variant for those. `@c2n/theme/report.json` lists what is mapped per package; MCP `get_theme` with a `tag` shows the mapping of one component.

## Grammar and states

`--c2-<component>__<part>[__<state>]--<property>`: `__` separates component / part / state, `--` separates the CSS property. States: `hover`, `active`, `focus`, `selected`, `disabled`, `open`, `error`, `read-only`. Example: `--c2-checkbox__container__selected--background-color`.
