# The c2n application workflow

Build screens from `@c2n/*` web components with as little code as possible. Three layers, applied in this order.

## 1. Theme once

- Install `@c2n/components`, the one published component package. It brings in `@c2n/theme` and re-exports its stylesheets, so import them through it (`@c2n/components/theme.css`) and each component through its entry (`@c2n/components/<name>`). Icon sets are separate packages.
- Import `@c2n/components/theme.css` once at the application root (tokens + base theme). If the app already owns a token system, import only `@c2n/components/base.css` and bridge your tokens onto the `--c2-theme--*` names.
- Override the tokens that differ from the defaults on `:root` (light) and under your dark-mode selector. About 35 tokens (`--c2-theme--color-primary`, `--c2-theme--radius-md`, `--c2-theme--font-family`, `--c2-theme--focus-ring`, …) drive every component.
- Never set component variables globally when a token exists for the job.

## 2. Use the tags directly

- Register an element with a side-effect import (`import '@c2n/components/button'`) at the application entry, or in the module that renders it. An entry registers every element it groups (`@c2n/components/table` defines `c2-table` and `c2-table-column`); avoid the bare `@c2n/components` barrel, which registers the whole library.
- Write plain markup: `<c2-button>Save</c2-button>`. Attributes, slots and events come from the component API (MCP `get_component`, or `node_modules/@c2n/components/custom-elements.json`). Yarn Plug'n'Play has no `node_modules`: there, print one element's declaration with `yarn node -e "for (const m of require('@c2n/components/custom-elements.json').modules) for (const d of m.declarations ?? []) if (d.tagName === 'c2-button') console.log(JSON.stringify(d, null, 1))"`, run from the package that depends on `@c2n/components` (in a workspace, `yarn workspace <that package> node -e …`).
- Retrieve `get_examples` next: begin from the unmodified Default sample, then choose a look from the docs gallery: `view: "index"` lists every card with a summary and screenshot, `search_examples` finds a look across components, and `label: "<slug>"` fetches one. Copy its theme-following CSS, swap any remaining colour literal for your tokens, and start a variant from it with `generate_variant` `example`. Use `get_presets` when structured values are more useful than a complete pattern.
- Icons are components: `c2-feather-<name>` from `@c2n/feather-icons/icons/<name>.js`, sized and coloured through `--c2-feather-icon--size|color|stroke-width`.
- A component that appears once with the themed default look needs nothing else.

## 3. Name what repeats

The decision rule, cheapest first:

| Situation                                                                         | Do this                                                                                                      |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| The element appears once, default look is fine                                    | plain tag                                                                                                    |
| Same look repeats, markup is otherwise plain                                      | **CSS-class variant**: a class that sets `--c2-<component>__…` variables                                     |
| Same look **and** the same attributes / slots / accessible name repeat            | **wrapper component** in your framework (Astro/React/Vue/Lit) that renders the c2 element                    |
| The variant must be its own tag (used from strings, other Lit templates, shipped) | **Lit subclass** of the component with the variables baked into `static styles`                              |
| Several c2 components plus some logic repeat                                      | **composed component**: children's variables set on `:host`/a class, attributes forwarded, events re-emitted |
| No c2 component fits                                                              | app-level component styled with the same `--c2-theme--*` tokens; avoid patching installed packages locally   |

Every variant lives in one directory (`src/components/ui/`, `src/ui/`…), one file per variant, under the app's own prefix (`app-*`, `site-*`, `my-*`), never `c2-*`.

## 4. Verify

- Every element used is registered (no `HTMLUnknownElement`, no empty tags).
- The theme is imported exactly once (`@c2n/components/theme.css`, or `@c2n/components/base.css` when the app maps its own tokens); tokens overridden on `:root` and the dark selector.
- Prefer CSS custom properties. Every `::part()` selector must name a CSS part documented by `get_component`; no repeated inline `style="--c2-…"`.
- Every variable, attribute, slot and event name exists in the component API.
- Variant tags contain a hyphen and do not start with `c2-`.
- Light and dark both look right; build, lint and type-check pass.
