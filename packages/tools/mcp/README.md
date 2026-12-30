# @c2n/mcp

[Model Context Protocol](https://modelcontextprotocol.io) server that exposes the c2n web components to AI agents: component APIs (attributes, slots, events, native CSS parts, CSS variables with their theme tokens), usage and gallery examples, curated presets, the `@c2n/theme` tokens, variant code generation and the application workflow guides. Everything is bundled in `data/registry.json`, so it works offline in any project.

[![c2n Web Components MCP server](https://mcprush.com/badge/c2n-web-components-mcp/card.svg)](https://mcprush.com/to/c2n-web-components-mcp?ref=badge)

## Use

The server uses stdio and can be launched by any MCP host:

```bash
npx -y @c2n/mcp
```

Claude Code project `.mcp.json`:

```json
{ "mcpServers": { "c2n": { "type": "stdio", "command": "npx", "args": ["-y", "@c2n/mcp"] } } }
```

Codex project `.codex/config.toml`:

```toml
[mcp_servers.c2n]
command = "npx"
args = ["-y", "@c2n/mcp"]
```

Google Antigravity project `.agents/mcp_config.json` uses the same `mcpServers` command/args structure as the Claude example. The `@c2n/skill` package can install the skill and merge these configurations automatically.

Run the server from a project directory: it reports which `@c2n/*` packages are installed and serves the bundled API when the installed version differs. The registry is packaged locally, so tool calls do not require network access after installation.

Use `c2n-mcp --version` to inspect the installed server version and `c2n-mcp --help` for CLI usage.

The MCP server supplies structured component facts; it does not install component packages or edit an application by itself. Pair it with `@c2n/skill` when you also want the agent to follow c2n's application, theming and variant conventions. See the [AI tools guide](https://code2nguyen.github.io/web-components/guides/ai-tools) for the complete setup and example prompts.

## Verify the connection

Restart the agent after adding its MCP configuration, then ask it to use the c2n MCP server to list components or inspect `c2-button`. A connected client should expose the tools below and report `@c2n/*` packages installed in the current project. If the server cannot start, run `npx -y @c2n/mcp --version` in that project to distinguish an npm/runtime problem from an MCP client configuration problem.

## Tools

| Tool                 | Purpose                                                                                                                                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_components`    | Every component with tag, package, category, description, installed version                                                                                                                                       |
| `search_components`  | Free-text search across names, descriptions, attributes, slots, events, examples, icons                                                                                                                           |
| `get_component`      | Full API of one component, CSS variables grouped by part/state with their theme token; a long answer is shortened to fit and links the complete Markdown reference, and names the `include` that returns the rest |
| `get_api_contract`   | Typed, paginated API for one tag, with optional framework bindings, exact filters and installed manifest precedence                                                                                               |
| `get_composition`    | Plan up to eight tags together with registration paths, slot limits, parent and ID rules, shared state and a matching example                                                                                     |
| `get_examples`       | Usage rows and gallery cards; `view: "index"` lists every look (summary, screenshot)                                                                                                                              |
| `search_examples`    | Find a gallery look or search complete UI tasks with `collection: "blocks"`                                                                                                                                       |
| `get_pattern`        | List a block's frameworks or get its source manifest URL, c2n version and SHA-256 file revisions                                                                                                                  |
| `get_presets`        | Curated presets as CSS variable values                                                                                                                                                                            |
| `get_theme`          | The `--c2-theme--*` tokens, install/mapping snippets; per-component mapping with `tag`                                                                                                                            |
| `generate_variant`   | CSS class / HTML + style / Lit subclass / JSON from overrides, a preset or a gallery card                                                                                                                         |
| `validate_markup`    | Checks markup/CSS you wrote: native controls to replace, unknown tags/attributes/slots/events/variables                                                                                                           |
| `report_issue`       | Drafts a GitHub issue for a component problem (version, framework, checked repro and how it was run, existing issues) and a pre-filled form link; never submits                                                   |
| `get_changes`        | What changed after a version, up to another: breaking changes with their migration notes, fixes, features; filtered to the components the app uses (`tags`)                                                       |
| `get_workflow_guide` | `workflow`, `theming`, `design`, `variant-components`, `frameworks`, `reporting`, `dashboard`, `forms`, `data-tables`, `connect-data`, `admin-panel`                                                              |

### Machine-readable API contracts

Read `installation` on `get_api_contract` before generating imports. For example, `c2-code-viewer` returns `npm install @c2n/components shiki` in `installation.npm`. The command covers static imports. Check `lazy` for feature engines and `types` for additional TypeScript dependencies. Each map gives supported version ranges. Charts need their lazy engine to render. Some bundlers resolve all lazy imports during the build.

`missingRequired` lists static peers absent from the project's Node module lookup path. It checks presence, not version compatibility. Older installed manifests without installation metadata omit this section.

Call `get_api_contract({ tag: "c2-table", kind: "attribute", name: "row-key" })` to find its public property `rowKey`. Query `kind: "property"` for script bindings such as `dataSource`. The available kinds are `attribute`, `property`, `method`, `event`, `slot`, `cssPart` and `cssProperty`. Names are case-sensitive. Use `default` for the unnamed slot.

The tool advertises its output schema and returns the same contract in MCP `structuredContent` and JSON text. TypeScript clients can import `contractSchema` and the `ApiContract` type from `@c2n/mcp`. Schema version 1 includes the resolved tag, class and registration path, registry and installed versions, and the matching members. Types and defaults are source text. Simple string literal unions include `values`. Typed custom events include `detailType` when declared. Omitted metadata is unknown.

For `input`, `change` and `*-change`, inspect `behavior` on the event contract. `timing` distinguishes edits, commits, continuous updates and component-specific events. Check the description for the precise trigger. If `readFrom` is `element`, read the listed `properties` on the control itself, accounting for its mode. If it is `detail`, use `event.detail` with `detailType`. `silentWrites` lists direct property assignments known to leave that event silent. It does not cover method calls. Missing metadata, including on older installations, means unknown.

Query `kind: "method"` and `name: "setCustomValidity"` to check whether the installed control supports application validation errors. Clear a previous error with `setCustomValidity('')` before checking the built-in constraints again.

For methods, `type` includes the signature and `parameterDefaults` maps parameter names to unevaluated source expressions when present. For example, `c2-sheet.close` has type `(returnValue?: string) => void` and default `''`. A default before a required argument needs an explicit `undefined` placeholder to select that default. Never execute expressions from a manifest.

- `source: "installed"` uses the project's manifest. A readable manifest missing the requested tag returns `source: "missing"` with no members. Stop and verify the installation.
- `source: "registry"` uses the bundled API. Check the warning if a package is installed without a readable manifest.
- Each page has up to `limit` members (default 20, maximum 50). Keep the filters and pass `nextOffset` as `offset` until it is null. `total` counts all matches before pagination.

### Framework bindings

Pass `framework` to `get_api_contract` for `html`, `react`, `vue`, `angular`, `svelte`, `lit` or `astro`. For example, `get_api_contract({ tag: "c2-table", framework: "vue", kind: "event", name: "page-change" })` returns `@page-change="handleEvent"`. A React lookup returns an effect that attaches the listener and removes it on cleanup.

Read `integration.registration` and `integration.setup` first. Use each `binding.code` in its indicated context. Template fragments go on the element, child fragments on the slotted child, scripts run against an upgraded element and effects belong inside a React component. Replace `value`, `handleEvent`, `args`, `ref` and `el` with application values. Run any separate `cleanup` when detaching the element. Prefer property bindings for objects and functions. Use `get_workflow_guide` with topic `frameworks` for rendering and hydration details.

### Combining components

Call `get_composition({ tags: ["c2-table", "c2-table-column", "c2-table-pagination"] })` before combining components. The response places columns in the default slot and one optional pager in `slot="footer"`. The table supplies paging state. Counts apply to the matching children as a group and `max: null` means unbounded. The example includes a `get_examples` lookup for the complete source and styles. Matching block IDs work with `get_pattern`. A missing match leaves compatibility open. Run `validate_markup` on the actual markup.

To find a complete implementation, call `search_examples({ collection: "blocks", query: "save email preferences" })`. Use `tag` to narrow results to a participating component. Then call `get_pattern({ id: "notification-settings", framework: "react" })`. Omit the framework to list choices. Fetch the returned URL and verify the version and each file against the returned revisions before adapting the source. The registry ships metadata only. The live site can change between releases.

Gallery cards are served with a generated summary of what they change and CSS whose colours follow the `--c2-theme--*` tokens wherever a literal equals a token's value (`var(--c2-theme--color-outline, #d4d4d8)`), so a copied card follows the application's theme and dark mode. Each card also links light and dark PNG captures hosted with the docs site (`gallery-shots/<component>/<slug>.<theme>.png`, written by `apps/ui/scripts/gallery-shots.mjs` in the Pages deploy).

### Complete component Markdown

Every documented component and icon set has a versioned reference at its docs URL followed by `/llms.txt`, with authored usage guidance, code examples and the complete manifest API. For offline use, read the matching MCP resource, for example `c2n://component-markdown/button` or `c2n://component-markdown/line-chart`. Search results and `get_component` link to the public Markdown; the resource carries the version bundled with this server. Use the installed project's manifest when it differs from the reference version.

The Markdown is generated alongside the registry by `build:registry` and loaded lazily when a resource is requested.

## Validate from the command line

`validate_markup` is also a CLI, for CI and editor hooks. It reads HTML, JSX/TSX, Vue, Svelte, Astro, Angular and Lit templates and CSS, and checks them against the API of the `@c2n/*` packages the project has installed:

```bash
npx -y @c2n/mcp validate src            # exit 1 on errors
npx -y @c2n/mcp validate src --strict   # warnings fail too (native controls, box styling on a c2 host)
npx -y @c2n/mcp validate --hook         # Claude Code PostToolUse hook: reads the payload on stdin
```

It reports native `<button>`/`<input>`/`<select>`/`<textarea>`/`<dialog>`/`<details>`/`<progress>` elements that a `c2-*` element replaces, unknown `c2-*` tags, attributes, slots and `--c2-*` variables (with "did you mean"), events a `c2-*` element does not fire (with its event list), a static camelCase attribute the element ignores (`rowKey` for `row-key`), and box styling on a `c2-*` host (`border`, `padding`, `background`, `box-shadow`, `outline`; a radius alone is fine). It also checks composition the file shows for certain. Errors, because the markup does nothing: an element in the wrong container (a `c2-tab` in a `c2-card`, not `c2-tabs`), content a closed slot ignores (a `<div>` among a table's columns), and an attribute a container reads, written where it does not read it (`primary` outside a page header's `actions`). Warnings: too many or too few of a counted child (two `c2-pagination` in a table's `footer`), and an attribute that names the `id` of the wrong kind of element (a `c2-chart-legend` whose `for` is not a chart). Content that may come from an expression, a framework component or another template is never counted. A line holding `c2n-ignore`, or the line after a comment holding it, is skipped. In hook mode the findings go to stderr with exit code 2, which Claude Code hands back to the agent; `npx -y @c2n/skill install` registers that hook in `.claude/settings.json`. Three design rules, all warnings since the markup works. `marked-child-count`: more elements carry an attribute than their container acts on (two `primary` actions in a `c2-page-header`, which uses the first). `discouraged-content`: content a container's `@avoids` tag names, with its reason (a `c2-card` inside a `c2-card`). `token-drift`: a colour or shadow literal in the application's CSS that equals a theme token on a property that token is for (`background: #f4f4f5` is `--c2-theme--color-surface-container`), named with the `var()` to write. It leaves alone the application's own custom properties and `--c2-theme--*` mappings, gradients, blocks designed dark or on a strong colour, text and background that do not both have a role, chart data colours, and radii.

## Changes between versions

`get_changes` is also a CLI. An agent upgrading an app asks the version it upgrades to, which knows releases an older running server does not:

```bash
npx -y @c2n/mcp@1.0.40 changes --from 1.0.30 --tags c2-table,c2-select   # breaking changes (with migration), fixes, features
npx -y @c2n/mcp changes --from 1.0.30 --format json
```

Resources: `c2n://components`, `c2n://components/{tag}`, `c2n://theme`, `c2n://guide/{topic}`.

## Development

- `data/registry.json` is an ignored build artifact. `pnpm run build:tools` (repo root) regenerates it from the component manifests, docs content, presets and theme, then compiles `dist/` and refreshes the committed skill fallback.
- `dev`, `inspect`, `smoke` and `npm pack` automatically build the registry when needed.
- `pnpm --dir packages/tools/mcp run smoke` spawns the server over stdio and checks every tool.
- `pnpm --dir packages/tools/mcp run inspect` opens the MCP Inspector against the source entry (`node src/cli.ts`, Node 24 type stripping).

## AI readiness score

`pnpm run mcp:readiness` (repo root, after `pnpm run build`) answers one question with a number: _given a user requirement, can an AI independently find the correct c2n component, understand its API, generate valid code and use it correctly?_ The project skill `.claude/skills/ai-readiness` is how an agent runs it and fixes what it finds.

- **Component readiness** (`scripts/readiness/score.ts`): every component in the registry, scored 0–100 from deterministic checks on what an agent receives (the registry, the manifests, the framework declarations), weighted over six dimensions: identity and purpose 15, API documentation 25, usage examples 20, composition knowledge 15, framework integration 15, validation 10. A check that does not apply is left out of its dimension rather than passed.
- **Discovery** (`scripts/readiness/tasks.json`): 100 requirements written as an app developer would, each with the components that answer it, run through `search_components`; scored as the mean reciprocal rank, with hit@1 and hit@3. When an agent picks the wrong component in real use, add the requirement there.
- **Lab requirements** (`scripts/readiness/lab.ts`): the requirements the component lab's builds met with c2n components (`lab/specs` for the words, `lab/reports` for the components the build used), searched the same way and reported next to discovery, but not in the headline: they were written for a product, so a miss shows a word developers use that the docs do not. Every run measures them; a run with no changed component still records them when their result differs from the committed one (a lab spec, report or build, or a docs input such as `component-previews.ts`, can move it).
- **Agent run** (`pnpm --dir packages/tools/mcp run readiness:agent [--all --tasks a,b --model id --concurrency n]`, opt-in): starts Claude Code headless per requirement in an empty directory with only this MCP server, asks it to write `index.html`, and grades it — an expected tag used (40), no `validate_markup` error (30), the task's attributes and slots used (30). By default it runs the fixed `agentSet` of `tasks.json` (28 requirements, about $10), so runs stay comparable; it is not in CI.
- **Wiring comparison** (`pnpm --dir packages/tools/mcp run readiness:wiring [--arm before|after --tasks a,b --model id --concurrency n]`, opt-in, about $12): the requirements of `scripts/readiness/wiring-tasks.json`, whose answers are several elements wired together, built once against a registry with the composition grammar taken out and once with it; both arms are graded with the grammar on the agent's first draft and on its final file. Results go to `readiness/wiring.json`, the files the agents wrote to `test-results/readiness-wiring/`. Not part of the headline.

### Integration evaluation

After `pnpm run build:registry`, run `pnpm run mcp:eval` at the repository root. The PR checks run this command too. It uses an in-memory MCP client and makes no model calls. The 16 tasks check the top block and its source filename, HTML composition, exact API facts and a binding for each of the seven framework targets. The prompts and expected answers live in `scripts/readiness/integration-tasks.ts`. Failed tasks set a nonzero exit status.

To measure agent answers, use an authenticated Claude Code installation. These optional runs incur model charges. Choose a fixed model and use a separate, already built checkout for the baseline server. For example, run a small paired comparison first.

```sh
pnpm run mcp:eval --live --model sonnet --before /path/to/previous/packages/tools/mcp/dist/cli.js --tasks pager,identity,vue
```

Omit `--tasks` for all 16 tasks. Omit `--before` to run only the current server. Use `--claude` for a custom executable path. Each task runs in a fresh directory, with the same prompt and grading registry on both sides. Order alternates by task. Only the server changes. The model may solve a task without calling MCP, so inspect tool usage before drawing conclusions.

Reports under `test-results/mcp-eval/` include the answers, failures, scores by area, tool calls and reported cost. `tools.json` measures server responses. Live runs write `after.json` and paired runs add `before.json` and `comparison.json` with improved and regressed task IDs. Each run replaces its corresponding files. The fragment checks expect the requested spelling and syntax. The markup checks use the validator and inspect relationships. They do not execute generated code or measure browser behavior. Repeat paired runs to check for model variance.

### Readiness scoring

The headline is component readiness 70% and discovery 30%, or 50/20 plus the agent run's 30% when one exists.

**Call log.** With `C2N_MCP_LOG=<file>` in its environment the server appends one JSON line per tool call (`src/call-log.ts`): the tool, its arguments (`validate_markup`'s code by length only), the component or block ids a search returned, the component a `tag` resolved to and what `validate_markup` reported (severity and rule). Calls are appended only while that file exists, so creating it arms the log and deleting it disarms it; only the arguments that say what was asked (`query`, `tag`, options) are logged as written, a `filename` by its extension, and any other text (code, CSS, issue text) by its length and a list or record by its number of entries, and a logging failure never fails a call. Two limits: a call the SDK rejects before its handler runs (arguments that fail the schema) is not logged, and while armed the results of `search_components`, `search_examples`, `list_components` and `validate_markup` are computed a second time for the log, after the answer is sent (an embedding app calls `flushLogs()` from `src/call-log.ts` when it stops, as the CLI does; `list_components` with `installedOnly` re-reads what is installed then, so an install running during the call can make its logged hits differ). This repository's `.mcp.json` sets it to `lab/.armed/mcp-calls.jsonl` (ignored), which `lab/scripts/readiness.mjs` turns into a lab build report's AI readiness section.

**Runs and results.** By default a run scores only the components new or modified since the last one (their package outside `test/`, docs page or gallery, committed or not) and compares each with its last score; `--full` scores every component, and a change to the scoring itself makes the run full on its own. The registry is rebuilt first. Results are committed in `readiness/`: `baseline.json` (the last run, one line per component, with the commit it measured), `report.md` (the last full run), `changes.md` (the last changed-only run) and `agent.json` (the last agent run). `--fail-on-regression` exits 1 when a scored component lost points; `--min <score>` when the library score is below it.
