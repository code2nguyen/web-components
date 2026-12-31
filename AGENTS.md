# AGENTS.md

This file provides shared guidance to Claude Code and Codex when working with code in this repository. It holds what every session needs; the rest lives next to the code it describes (see "Where the rest lives").

For changes to AI tooling, skills, installation, distribution or agent-facing documentation, read [AI architecture](docs/agents/ai-architecture.md) first. It connects the package guides and lists the documentation and generated files to check together.

## Overview

`@c2n/web-components` is a pnpm-workspace monorepo of Lit 3 web components. Each component is its own **private** workspace package (`@c2n/<name>`, `"private": true`, sibling `@c2n` dependencies as `"workspace:*"`); the one published component package is `@c2n/components` (`packages/umbrella`), which bundles them all. The public packages (`@c2n/components`, `@c2n/core`, `@c2n/data`, `@c2n/theme`, the icon sets, the tools, and `@c2n/angular`) share one version, the root `package.json`'s, set by `scripts/release.mjs` and published with `pnpm -r publish`. Work-in-progress packages are marked `"c2n": { "status": "wip" }` — `private` no longer means WIP, and the discovery scripts read that field. Components are registered as custom elements with the `c2-` tag prefix. Component browser tests use Playwright with one shared Vite server; suites live in each package's `test/` directory. Unit tests use Node 24's built-in runner and are consolidated by `pnpm run test:unit`. See `tests/README.md`.

## Commands

```bash
pnpm install                      # root install wires all workspaces (pnpm version: `packageManager` in package.json)

pnpm test                         # changed component browser tests in Chromium
pnpm run test:cached              # opt-in Turbo cache for repeated browser runs (--force reruns)
pnpm run test:all                  # all components in Chromium, Firefox and WebKit
pnpm run test:type-check           # type-check test infrastructure and scenarios
pnpm run test:unit                 # all Node unit tests (Turborepo cache; --force reruns, --watch uses Node directly)
pnpm run test:unit:coverage        # cached unit suite with core/component reports restored in coverage/unit/

pnpm run build                     # turbo: type-check + vite build for every component package (cached)
pnpm exec turbo run build --filter=@c2n/checkbox  # build one package, after the packages it depends on
pnpm --dir packages/components/checkbox run dev    # vite dev server against that package's index.html harness
pnpm --dir packages/components/checkbox run type-check  # that package's tsc only: its dependencies must already be built

pnpm run ui                        # build all components, then astro dev (apps/ui)
pnpm run ui:dev                    # astro dev only (uses previously built dist/)
pnpm run ui:build                  # build components + astro build

pnpm run lint                      # Oxlint (cached by Turborepo)
pnpm run lint:fix
pnpm run format:check              # Oxfmt
pnpm run format:fix
pnpm run fix                       # lint:fix + format:fix
pnpm run check:docs-mdx [file…]    # docs MDX compiles, gallery Default cards are plain: seconds, no site build
pnpm run check:inert                # after ui:build: no c2-* element in apps/ui/dist left inert behind defer-hydration
pnpm run check:gallery-fit         # after ui:build: no gallery card is squeezed by the number of cards on its row (blocks-tests.yml runs it)
pnpm run check:blocks              # after ui:build and build:registry: every block is the same on the site, in the MCP registry and in the skill's links
pnpm run check:ai-docs             # the skills CLI install command in the four docs pages lists every public skill (part of check:agent-docs)
pnpm run check:pr                  # CI's gates in one run, one summary table; component suites in Chromium only (--fast: skip builds and browser suites)

pnpm exec turbo run build --filter=@c2n/theme  # regenerate @c2n/theme (tokens.css, base.css, tokens.json, report.json) from the component manifests
pnpm run build:tools               # after the root build: @c2n/mcp registry (packages/tools/mcp/data/registry.json) + @c2n/skill catalog/version sync
pnpm run mcp:smoke                 # spawn the MCP server over stdio and exercise every tool
pnpm run mcp:eval                  # after build:registry, grade 16 MCP integration tasks without calling a model
pnpm run mcp:readiness             # AI readiness: components changed since the last run vs their last score (--full for all) → packages/tools/mcp/readiness/ (committed); skill: ai-readiness
pnpm run mcp:inspect               # MCP Inspector against packages/tools/mcp/src/cli.ts
pnpm run generate                  # scaffold a new component (plop)
pnpm run changelog                 # regenerate CHANGELOG.md + apps/ui/src/data/changelog.json from git history (--next <version> files unreleased commits under it)
pnpm run clean                     # nuke node_modules, dist, types, custom-elements.json, pnpm-lock.yaml
```

Release (`scripts/release.mjs`, `pnpm -r publish`) and the changelog generator: `docs/agents/release-and-changelog.md`. Write commit subjects as Conventional Commits with the package as scope (`feat(table): …`) — that subject is the changelog line.

Claude Code on the web: `.claude/hooks/session-start.sh` (registered in `.claude/settings.json`, remote sessions only) runs `pnpm install` and `build:registry` for `@c2n/mcp`, so the `c2n` server in `.mcp.json` can start in a fresh clone (it needs `node_modules` and the ignored `data/registry.json`), and exports `CHROMIUM_PATH` for the container's preinstalled Chromium, which `playwright.config.ts` launches when set. It also points `origin/HEAD` at `develop`, which a cloud clone lacks and `/security-review` diffs against.

After every file Claude Code writes, `.claude/hooks/post-edit.sh` (a `PostToolUse` hook, local and remote) formats it with Oxfmt and checks its c2 markup with `c2n-mcp validate --hook`, handing its errors back to the agent under `apps/ui/src/`, `apps/examples/`, `apps/reference/` and `lab/apps/` (warnings stay quiet: those trees carry accepted ones). For a docs page under `apps/ui/src/content/` it also runs `pnpm run check:docs-mdx` on that page: MDX that does not compile (`<GalleryGrid min=360>`: an attribute value needs quotes or braces) and a gallery `Default` card that sets a `--c2-*` variable come back at once, not from `ui:build` or `docs:check` minutes later.

Codex loads `.codex/hooks.json` from a trusted checkout. Its `SessionStart` hook prepares a fresh checkout through Claude's setup script only when dependencies or the MCP registry are absent; its `PostToolUse` adapter sends every file in an `apply_patch` to the same `.claude/hooks/post-edit.sh`. Codex discovers project skills in `.agents/skills/`, while `.codex/` holds its hooks and MCP configuration.

The root `.ignore` keeps generated files out of ripgrep-based search (the component manifests, each one JSON line of up to 2 MB, the umbrella's `src/`, the skill's generated component catalog, the changelog, the lockfile): read one by path, or search them with `rg --no-ignore-dot`, when they are what you need.

CI (`.github/workflows/deploy.yml`, Node 24, on every push to `develop`) runs `pnpm install --frozen-lockfile`, `pnpm run lint`, `pnpm run format:check`, `pnpm run ui:build`, `pnpm run check:inert` (no `c2-*` element in the built site stuck behind `defer-hydration`), `pnpm run build:tools`, `pnpm run test:unit:coverage` (the pull-request checks run it after `build:registry` too), `pnpm run mcp:smoke`, `pnpm run check:blocks` (the blocks of the built site match the MCP registry), a `git diff --exit-code` freshness check on the generated skill catalog / plugin files, the slot-styling audit (`scripts/data/slot-styling-audit.json`) and `lab/GAPS.md` (both also checked on pull requests, as are the generated Svelte types, `packages/umbrella/src/svelte.d.ts`), and deploys `apps/ui/dist/` to GitHub Pages. `pnpm run check:lifecycle` (no reactive write in `firstUpdated()`, no slot state that relies only on `slotchange`; today's violations sit in the ratchet `scripts/data/lifecycle-known.json`, which only shrinks), `pnpm run check:agent-docs` (paths named in the guidance files exist, every `CLAUDE.md` imports its `AGENTS.md`, one copy of each skill with its folder's name, `.claude/settings.json` names only hooks and commands that exist, and, through `pnpm run check:ai-docs`, the four installation pages give the skills CLI command for every public skill), `pnpm run check:reachability` (every component reachable through MCP and `/llms.txt`) and `pnpm run check:app-markup` (no `validate` errors in `apps/ui/src`, `apps/examples`, `apps/reference` and `lab/apps`) run there and on pull requests. On pull requests, `pnpm run check:component-template` also renders the generator's component template and checks it against the skeleton in `packages/components/AGENTS.md`. Match those checks before pushing. A husky `pre-commit` hook runs lint-staged (Oxfmt + Oxlint --fix), and `pre-push` refuses a branch that still carries a `fixup!` commit. `chart-engine-tests.yml` runs the chart suite with every chart on the native engine (`C2N_CHART_ENGINE=native`) when a pull request touches the charts. `blocks-tests.yml` runs the blocks' page tests and builds their exported files in every framework, on every pull request (`apps/ui/AGENTS.md`; not part of `check:pr`). On pull requests, `component-tests.yml` also runs `node lab/scripts/readiness.mjs --check` (the lab reports' generated AI readiness sections: a component change that breaks a lab build's markup, or a validator change, makes them stale; regenerate with `--all`).

## Where the rest lives

A `CLAUDE.md` in a subdirectory loads automatically once a Claude Code session reads or edits a file under it. A file under `docs/agents/` never loads on its own: open it when the task matches. When a task changes an area from outside it (the root `package.json`, `scripts/`), read that area's file first. Every `CLAUDE.md` contains only `@AGENTS.md`, importing the shared guidance beside it, and every skill exists once (`.agents/skills/*` and `.claude/skills/*` link to the same folders). Codex loads the `AGENTS.md` files from the repository root down to its working directory only, not when it opens a file elsewhere: from the root, open the files the table names.

| File                                       | Read it for                                                                                                                                                                                                                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/components/AGENTS.md`            | Any component work: the six foundation rules in brief, theming grammar and design tokens, component conventions (host attributes, `customElement`/`property` imports, events, field protocol, messages), modern web platform rules, the manifest pipeline (JSDoc → docs UI) |
| `packages/icons/AGENTS.md`                 | Icon sets: generated Feather/Phosphor packages, the hand-drawn `symbols` and `task-icons`, adding an icon set                                                                                                                                                               |
| `packages/umbrella/AGENTS.md`              | `@c2n/components`, the only published component package: bundle, generated inputs, size budget                                                                                                                                                                              |
| `packages/tools/framework-types/AGENTS.md` | Generated React/Vue/Svelte/Angular glue, IDE data, framework bindings                                                                                                                                                                                                       |
| `packages/tools/mcp/AGENTS.md`             | `@c2n/mcp`: registry, gallery screenshots and audit, `validate_markup`, search and readiness scoring                                                                                                                                                                        |
| `packages/tools/skill/AGENTS.md`           | `@c2n/skill` and its installer                                                                                                                                                                                                                                              |
| `packages/tools/theme/AGENTS.md`           | `@c2n/theme` generator                                                                                                                                                                                                                                                      |
| `packages/adapters/AGENTS.md`              | `@c2n/angular` (ngc build, value accessors)                                                                                                                                                                                                                                 |
| `apps/ui/AGENTS.md`                        | The docs site: collections, Docs/Gallery/API pages, gallery card authoring, studio/inspector, MDX islands, dogfooding `c2-*` in the site, `COMPONENT-FEEDBACK.md`                                                                                                           |
| `apps/examples/AGENTS.md`                  | Example apps and the per-framework interop traps (React, Angular, Vue, SvelteKit, Next.js, Astro)                                                                                                                                                                           |
| `apps/reference/AGENTS.md`                 | The reference app on a real database: access rules, the table query in SQL, its tests                                                                                                                                                                                       |
| `lab/AGENTS.md`                            | The component lab                                                                                                                                                                                                                                                           |
| `docs/agents/ai-architecture.md`           | AI tooling, skills, installation, distribution, MCP registry inputs and documentation checks                                                                                                                                                                                |
| `docs/agents/ui-design.md`                 | Before designing or changing anything a person sees (component, block, gallery card, example app, docs page): familiar patterns first, every state, the visual quality bar, the design review                                                                               |
| `docs/agents/component-foundation.md`      | Before designing a component or adding a feature: the six foundation rules in full, their scope, companion-element variants                                                                                                                                                 |
| `docs/agents/changing-a-component.md`      | Changing an existing component: one checklist per change (attribute, CSS variable, slot, event, text, bug fix) and the commands that verify it                                                                                                                              |
| `docs/agents/adding-a-component.md`        | Scaffolding a component and making it reachable through MCP and `/llms.txt` (what `check:reachability` enforces)                                                                                                                                                            |
| `docs/agents/removing-a-component.md`      | Removing a component package: wiring, generated files, exception lists, the lockfile leftover                                                                                                                                                                               |
| `docs/agents/pinned-dependencies.md`       | Upgrading Vite, Astro, esbuild, sharp or `@astrojs/lit`: the `@lit-labs/ssr` override and the install-script allowlist                                                                                                                                                      |
| `docs/agents/release-and-changelog.md`     | Release workflow, versioning (`scripts/release.mjs`), changelog generation                                                                                                                                                                                                  |
| `docs/planning/`                           | Roadmaps, candidate research and action plans: intent and history, not current rules. Open only for planning (what to build next, a missing component); `docs/planning/README.md` says which are maintained                                                                 |

## Repository layout

- `packages/components/*` — the component packages (private workspaces, `@c2n/<name>`).
- `packages/icons/*` — icon-set packages (`@c2n/feather-icons`, `@c2n/phosphor-icons`, `@c2n/symbols`, `@c2n/task-icons`).
- `packages/umbrella` — published `@c2n/components`, which bundles every component. User-facing docs and the docs site import `@c2n/components/<name>`, never a workspace package.
- `packages/tools/mcp` (`@c2n/mcp`), `packages/tools/skill` (`@c2n/skill`), `packages/tools/theme` (`@c2n/theme`), `packages/tools/framework-types` (`@c2n/framework-types`) — published tooling, built by `pnpm run build:tools`, not the root `build`.
- `packages/adapters/*` — framework adapters (`@c2n/angular`).
- `packages/tools/config` — private (`type: module`); holds the shared `tsconfig.lib.json`, `tsconfig.node.json`, the shared generator formatter (`format.js`), and pins the toolchain (TypeScript, Vite, Oxfmt, lit-analyzer). Every package lists it as a devDependency. `oxlint .` lints the whole monorepo using `.oxlintrc.json` (ignores and rule overrides live there). Node globals are enabled for `**/*.config.*`, `scripts/**` and any package-local `**/scripts/**` (e.g. the icon generators).
- `packages/tools/sass` — shared SCSS: `css-variable.scss` (the theming engine), `variables.scss`, `animation.scss`.
- `packages/tools/playground` — Vite sandbox app with an older, unrelated `json-form` experiment (a `json-form` element, not `c2-json-form`); no build script.
- `packages/core` — **is itself a package** (`@c2n/core`), not a directory of packages: shared TS helpers (`dom-helper`, `css-helper`, `lit-helper`, controllers). Plain `tsc` build, subpath exports only (`@c2n/core/dom-helper.js`) — no barrel index. It is listed in `pnpm-workspace.yaml` as the bare path `packages/core`, unlike the `components/*` and `tools/*` globs.
- `packages/data` — `@c2n/data`, published connectors from files (CSV, Excel) and HTTP APIs to the data components: plain functions, no element, one package like `packages/core`. Its unit tests and its worker's browser test are in `test/`.
- `apps/ui/` — the Astro docs site (`@c2n/ui`); anything app-level belongs under `apps/`, not `packages/`.
- `apps/examples/*` — complete example apps per framework, embedded in the docs site under `/demo/<id>/`. Runtime AI SDK integrations and browser tool registrations are app-owned examples, using the public component APIs.
- `apps/reference/*` — complete applications with a server and a database (`admin-nextjs`: Next.js, Postgres, Drizzle, Better Auth), not deployed; tested by `reference-app.yml`.
- `lab/` — the component lab (not a workspace package; only `lab/apps` is one, `@c2n/lab-apps`, so its apps resolve `@c2n/components`).
- `scripts/generator` — plop generator; `scripts/cem-plugin-customize` — custom-elements-manifest analyzer plugin.
- Package **directories** are grouped (`components/`, `tools/`) but npm **names** are flat — `packages/components/avatar` is `@c2n/avatar`, `packages/tools/sass` is `@c2n/sass`. Every cross-package reference (`@c2n/core/dom-helper.js`, `@use '@c2n/sass/...'`, `extends: "@c2n/config/tsconfig.lib.json"`) resolves by package name, not by location.
- `design-board` and `playground` are work-in-progress and deliberately excluded from the root `build` graph.

## Build orchestration

Turborepo drives everything: the tasks are in the root `turbo.json`, and a package with needs of its own extends it with a `turbo.json` beside its `package.json` (`packages/tools/theme`, `framework-types`, `mcp`, `skill`, `packages/umbrella`, `apps/ui`). Per package, `build` depends on its own `type-check`, and `type-check` on the `build` of every package its `package.json` depends on (`^build`), so `@c2n/core` and any sibling component are built first: a package that imports a sibling lists it in `dependencies` (`"workspace:*"`), or a clean build type-checks it before the sibling's declarations exist. Root scripts pick packages with filters: `pnpm run build` is every package under `packages/components/*` and `packages/icons/*` (minus the work-in-progress `design-board`: `--filter=!@c2n/design-board`) plus `@c2n/core`, `@c2n/data`, `@c2n/theme`, and `@c2n/angular`; `examples:build` is `apps/examples/*`; `ui:build` is the site, whose `turbo.json` depends on the theme (and so every component) and on every example app. `@c2n/theme` reads every manifest, so its `turbo.json` lists every component's `@c2n/<name>#build` (the plop generator appends it). To build one package and what it needs, `pnpm exec turbo run build --filter=@c2n/<name>`; `pnpm --dir <package> run build` runs only that package's own command.

Turborepo caches a task by its inputs (the package's tracked and untracked files, minus the generated `react.*` and `vue.*` that `turbo.json` excludes), its dependencies' hashes and the global inputs (`packages/tools/config`, `packages/tools/sass`, the CEM plugin, `pnpm-workspace.yaml`, the Oxfmt config): a second `pnpm run build` with nothing changed restores everything from `.turbo/`, and a change to one component rebuilds that component, the components that depend on it and the theme. A committed generated file that is also an output (a component's `custom-elements.json`, the skill catalog) still counts as an input, so a build that changes it rebuilds its package once more on the next run; declaring it an output is what makes a cache hit restore it over a hand edit, which CI's freshness check then reports. In CI the cache is shared between runs through the GitHub Actions cache (`rharkor/caching-for-turbo`), except in the release job, which builds what it publishes from scratch. Tasks that write committed files across the repository (`@c2n/framework-types`) or read files outside their package without declaring them (the docs site) are `cache: false`. The root `package.json` depends on no workspace package that depends on components: Turborepo folds the root's internal dependencies into every task's hash, so one there would make any component change rebuild everything. Component `vite.config.ts` files import the CEM plugin as `../../../scripts/cem-plugin-customize/index`.

pnpm's `node_modules` is strict: a package resolves only what its own `package.json` declares, and only its own dependencies' binaries are on its scripts' `PATH`. So every package that runs `tsc` or `vite`, imports `vite-plugin-cem` or `@use`s `@c2n/sass` declares them (the toolchain as `"catalog:"`, pinned once in `pnpm-workspace.yaml`; published packages write the version out: `scripts/catalog-pins.test.mjs`), and every `@c2n/*` dependency is `"workspace:*"`. Root-level scripts, `tests/` and `lab/` resolve from the root `package.json` (the lab apps from `lab/apps/package.json`). A script that needs every workspace package lists them with `workspacePackages()` from `@c2n/config/workspace.js`, not by reading `node_modules/@c2n`.

Vite lib config per package: single ES output, `minify: false`, and `external: /^lit|@c2n/` — Lit and sibling `@c2n/*` packages are never bundled into a component. Keep cross-package dependencies minimal; import through the published subpath (`@c2n/core/dom-helper.js`), not relative paths across packages.

## Pinned dependencies

`pnpm-workspace.yaml` pins `@lit-labs/ssr` to 3.2.2 through `overrides` (for `@astrojs/lit`), and lists the dependencies whose install scripts pnpm may run (`onlyBuiltDependencies`). **Read `docs/agents/pinned-dependencies.md` before upgrading Vite, Astro, esbuild, sharp or `@astrojs/lit`.**

## Component foundation

The six rules every component follows. The full text, with scope and references, is in `docs/agents/component-foundation.md`; read it before designing a component or adding a feature.

| Concern      | Mechanism                                                                 | Not                                                    |
| ------------ | ------------------------------------------------------------------------- | ------------------------------------------------------ |
| Presentation | `--c2-*` CSS variables                                                    | a `size`/`color`/`variant` attribute for a look        |
| Extension    | named slots (wrapper exported as a `part`), then `render<Part>` functions | a flag or enum per content variation, a forked copy    |
| Data         | declarative markup **and** an in-memory property, plus a `dataSource`     | a property-only API, or a fetch built into the element |
| Actions      | an action zone: a named slot the app fills, plus methods and events       | a built-in button, flag and event per command          |
| Text         | message tokens in `src/messages.ts`, translated by the app                | a string literal in the template                       |
| Proof        | a live card in the component's gallery (`apps/ui/src/content/gallery/`)   | a feature that exists only in the API table            |

**A complex feature is a variant component, not more code in the base.** A feature that can work alone and costs a lot of code goes in a companion element that extends the component, with its own import (`c2-progress-button`, `c2-mention-textarea`); a simple one, or one that needs another feature of the component, stays inside. How to decide, with sizes: "Variants are companion elements" in that file.

Three rules that bite outside a component's own files too: never write an attribute on a component's host or on author light-DOM children (use `ElementInternals` and manual slot assignment); import `customElement` from `@c2n/core/element-helper.js` and `property` from `@c2n/core/lit-helper.js`, not `lit/decorators.js`; every public CSS variable has an `@cssproperty` JSDoc line, or it is missing from the docs.

## UI design

c2n is a design system: every block, component and example must be beautiful, modern, very clean and pleasant to use. Before drawing anything, look at how well-known products handle the same job and follow that convention; then design every state, remove what does not earn its place, and look at the result in light, dark and at phone width. **Read `docs/agents/ui-design.md` before any work a person will see**, and have the `ui-designer` subagent take part in it twice: on the mock before the code, and on the result before the pull request (section 4 of that file).

## Browser support

The components support the **latest two stable versions** of Chrome, Edge, Firefox and Safari (desktop and iOS), and nothing older. A version is what browserslist's `last 2 versions` counts: a Safari point release (26.2, 26.3) is a version of its own, so the window is the newest two releases, not two major lines. A platform feature that every one of those versions has is used freely, with no fallback and no feature detection. A feature that one of them lacks needs a fallback that works there, until that version drops out of the window. Do not add code, polyfills or tests for an older browser, and do not report a missing one in a review. Details: "Modern web platform" in `packages/components/AGENTS.md`.

## Code style

Oxfmt: single quotes, no semicolons, print width 160, 2-space tabs. `.oxfmtrc.json` preserves the repository formatting scope and disables automatic `package.json` key sorting. Astro files are supported directly. Generators format their output with `@c2n/config/format.js` and the same config.

Oxlint covers JS, JSX, TS and TSX with the root `.oxlintrc.json` (including `no-explicit-any` and unused-variable warnings with `_` for ignored args). Its explicit rules retain the prior lint policy, including the experimental `no-undef` and `no-useless-assignment` rules. Vue SFCs are covered by Oxfmt and `vue-tsc`; Astro, MDX and Svelte are outside the root lint scope. The root format scripts and post-edit hook cover the same extensions as before (`cjs`, `html`, `js`, `json`, `md`, `ts`, `tsx`, `vue`).

## Before opening a pull request

Pull requests target `develop`. Before opening one, review the branch's changes and act on what the reviews find:

1. Run `/code-review` on the branch. Fix the confirmed bugs. For a finding left unfixed, say why (not a real bug, out of scope, or left for a follow-up).
   **Then review again: one round is not enough.** Fixes are new, unreviewed code, and a second pass routinely finds bugs the fixes introduced (on the AI readiness lab work, pass 2 found three `important` bugs in pass 1's fixes). Repeat review → fix until a pass reports no `important` finding. Do not wait for an empty list: the reviewer always returns a few nits, so past that point fix the cheap nits and name the rest, with the reason, in the pull request. Commit each fix as a fix-up of the commit it corrects (`git commit --fixup=<sha>`), so review rounds do not become changelog lines; step 6 squashes them before the push.
2. Run `/security-review` on the branch and handle its findings the same way.
3. When the branch changes a component, run the `modern-web-review` skill: `node .claude/skills/modern-web-review/scripts/scan.mjs` must pass (fix each error or justify it with a `modern-web-ignore` comment), then review the diff against its old → new pattern table and the guides for what the component does. Handle its findings the same way. Then have the `component-reviewer` subagent (`.claude/agents/component-reviewer.md`; Codex: follow that file as a checklist) review the diff against the foundation rules and component conventions, and handle its findings the same way.
4. When the branch changes a component (new or updated) or its docs, review it in the docs app by screenshot: `pnpm run ui:build`, then `node .claude/skills/new-component/scripts/doc-screenshots.mjs <id> [--press "<button name>"]…`, and look at every image (both themes, every gallery card, interactive states, `aria.txt`) as step 8 of the `new-component` skill describes. Fix what it shows.
5. When the branch changes what a person sees (component, block, gallery card, example app or docs page), have the `ui-designer` subagent (`.claude/agents/ui-designer.md`; Codex: `.codex/agents/ui-designer.toml`) review screenshots of every state against `docs/agents/ui-design.md`. `pnpm run check:pr` lists the changed files that call for it. Fix every "must fix" and ask again until it says **ready**, handle the rest like the other reviews' findings, and show the pictures to the person who asked for a new or changed look before merging it.
6. Run `pnpm run check:pr` (CI's gates in one run, one table, logs in `.check-pr/`; it runs the changed component suites in Chromium only, so run `pnpm run test:all` too when a component's behaviour changed), then **squash every `fixup!` commit into the commit it corrects before pushing**: `GIT_SEQUENCE_EDITOR=: git rebase -i --autosquash origin/develop` (the editor override makes it non-interactive), and check that `git log origin/develop..` shows no `fixup!` subject. A branch already pushed is squashed the same way and pushed with `--force-with-lease`. The husky `pre-push` hook refuses a push that still carries a `fixup!` commit. Then open the pull request. Its description lists what each review found (code, security, modern web, design, with the designer's verdict and the squashed commit it holds for), what the screenshot review caught, and what was done about it.

Do not open a pull request while any review still has an unanswered finding.

Once it is open, the `pr-monitoring` skill takes it to merged when asked: it watches the checks, fixes failures and conflicts with the base, answers review comments, and merges when everything is green.

### What a review looks for

For `/code-review`, `/security-review` and human reviewers alike. Apps we do not see depend on `@c2n/components`, `@c2n/mcp` and `@c2n/skill`, so **a change that breaks an app silently is the worst bug there is** (a public API removed, a hydration mismatch under SSR, an element that no longer registers): rank findings by that. Report each with a concrete failure — the markup, framework or state that leads to it and what the user sees. Skip what Oxfmt or Oxlint settle, and skip generated output (the umbrella's `src/` and generated `package.json` keys, the skill catalog, `CHANGELOG.md`/`changelog.json`, `custom-elements.json`, the MCP registry) unless it is stale or hand-edited. The component rules themselves are in `packages/components/AGENTS.md` and `apps/ui/AGENTS.md`; on top of them:

- **Public API.** A component's public surface is its tag, attributes and properties, events (with `detail` and bubbling), slots, `--c2-*` variables, `::part()` names, methods and its `@c2n/components/<name>` path. Removing or renaming any of it, or changing a default, is breaking: it needs explicit sign-off and a `!` commit with a `BREAKING CHANGE:` footer. A public change whose `custom-elements.json` was not rebuilt is a finding.
- **Lifecycle.** No `requestUpdate()` or reactive-property write in `firstUpdated()`, and no slot state that relies only on `slotchange` (`pnpm run check:lifecycle`). Nothing touches `window`, `document`, `customElements` or layout at module load or in the constructor (it breaks server rendering). What `connectedCallback` adds (listeners, observers, timers, frames), `disconnectedCallback` removes: an element can be moved, removed and re-added. The one exception is a page-level singleton installed once and shared by every element, such as `observeSubmitAttempts()` (`@c2n/core/submit-attempt.js`), or `installPressedFocus()`, which `customElement` installs.
- **Packaging.** Lit comes from `lit`, never `lit-html`, `lit-element` or `@lit/reactive-element`. A new runtime dependency ships to every user: question its size, maintenance and licence, and whether it stays external in the umbrella; a raised size budget needs a reason in the PR. Ratchet lists (the dogfooding `KNOWN` list, `apps/ui/gallery-audit.known.json`, `check-reachability.ts`'s `KNOWN`, `scripts/data/lifecycle-known.json`) only shrink.
- **Security.** Content is untrusted: `unsafeHTML`, `innerHTML` and `unsafeSVG` carry only constants (icons, glyphs) or the highlighter's escaped output (`c2-code-viewer`), never an attribute, slot, paste or data. Editors that parse pasted HTML or markdown (`c2-page-editor`, `c2-notepad`, the code editors) drop `javascript:`/`data:` links, scripts, event handlers and `<style>`. Chart tooltips and labels built as HTML strings escape their data. `@c2n/mcp`'s `validate` and its hook only read the files named; `npx @c2n/skill install` only writes the files it lists, inside the project and its marker blocks, and runs no script from the files it installs (`npx` itself downloads `@c2n/skill` when it is not installed, which is why every command names the scoped package). Workflows: no `pull_request_target` running PR code, npm publishing only from the release job, through trusted publishing (no npm token), actions outside `actions/*` pinned to a SHA.
- **Browsers.** Judge platform features against the latest two versions of each browser ("Browser support" above). Behaviour in an older browser is not a finding.
- **Tests.** A behaviour change comes with a Playwright test in the package's `test/` suite, and a bug fix's test fails without the fix. Tests wait on a state, not a fixed timeout, unless the wait is the behaviour.
- **Commits.** A `feat` or `fix` subject is written for a user of the component (it becomes the changelog line); flag an internal or vague one.

## Browser usage

Do not use Chrome, browser debugging, browser automation, screenshots,
DOM inspection, DevTools, or browser MCP tools unless explicitly requested
by the user. The standing exceptions are the headless screenshots of
"Before opening a pull request", which the maintainer asked for: the docs-app
review (the `doc-screenshots.mjs` script of the `new-component` skill) and the
design review (`docs/agents/ui-design.md`).

Prefer source-code inspection, terminal commands, tests, and application logs.
