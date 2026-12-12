# @c2n/theme

Guidance for `packages/tools/theme`. Claude Code loads this file when it works in this directory; the repo-wide rules are in the root `CLAUDE.md`. Paths are relative to the repository root.

`packages/tools/theme` — published `@c2n/theme`: the `--c2-theme--*` design tokens (`src/tokens.ts`, single source of truth) and a **generated** base theme. `scripts/theme-generator/` (Node 24 erasable TS) reads every `@c2n/*/custom-elements.json` of the workspace packages (`pnpm-workspace.yaml`, through `@c2n/config/workspace.js`), classifies each documented CSS variable (`classify.ts` rule table, hand-curated exceptions in `overrides.ts`) and writes `dist/tokens.css`, `dist/base.css` (`--c2-<component>…: var(--c2-theme--…, <original default>)` per mapped variable), `dist/theme.css`, `dist/components/<name>.css` + `<name>.own.css` (the base theme per package, below), `dist/tokens.json` (tokens + variable→token mapping) and `dist/report.json` (coverage, unmapped list). Output is build-only (not committed). Its `build` depends on every component build so manifests are fresh: the `dependsOn` list in `packages/tools/theme/turbo.json` (`@c2n/<name>#build`), which the plop generator appends new components to. Components are never modified by the theme.

Per-component stylesheets (`dist/components/`):

- `<name>.own.css` holds one package's mappings, and is the only file that does: every variable of `base.css` is in exactly one. A package with no mapping of its own gets none.
- `<name>.css`, the entry, holds no mapping: it `@import`s the entries of the components the package renders, then its own `.own.css`. "Renders" is `componentDependencies` in `manifests.ts`: `dependencies`, `peerDependencies` and `optionalDependencies` in `package.json`, plus the `c2-*` tags its built `dist/` writes outside comments (the generator warns about an undeclared one).
- Every package gets an entry. One with nothing mapped among itself and the components it renders holds only a comment, so `@c2n/components/theme/<name>.css` exists for every component.
- `.own.css` is kept out of the package's `exports` (`"./components/*.own.css": null`): on its own it leaves out the components a package renders.
- The generator warns about a dependency cycle between entries.
- The umbrella re-exports each entry as `@c2n/components/theme/<name>.css` (`packages/umbrella/scripts/bundle.ts`).

The token grammar and how components get mapped is "Design tokens" in `packages/components/CLAUDE.md`.
