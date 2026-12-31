# Testing

Playwright runs real component scenarios through one shared Vite server. Tests live beside each component in `test/`. The server compiles source and SCSS on demand; component and core imports resolve to source, so running the suites needs no package build or Astro app. `pnpm run test:type-check` is the exception: tsc resolves a component's `@c2n/*` imports through each package's `exports`, which point at the generated `dist/*.d.ts`, so it needs `pnpm run build` first — which is why CI builds before type-checking. Existing component Vite configs remain the standalone development/build harnesses.

## Run

```bash
pnpm install
pnpm exec playwright install chromium # once, and after Playwright upgrades
pnpm run test:button             # button, Chromium
pnpm test                       # changed component packages, Chromium
pnpm test --base=origin/develop # committed changes since a branch/ref
pnpm test packages/components/button/test # explicitly focus a component
pnpm test --grep 'keyboard'   # matching tests in changed packages
pnpm run test:all --list      # list tests without launching browsers
pnpm run test:type-check

pnpm exec playwright install         # install all three browser engines
pnpm run test:all                # all components, Chromium/Firefox/WebKit
pnpm run test:report             # inspect the last HTML report
```

`pnpm test` reads staged, unstaged and untracked files, then runs the suites belonging to changed `packages/components/*` packages, and that of `packages/data`. On a local feature branch it also includes committed changes since `origin/HEAD` (currently `origin/develop`); pass `--base=<branch-or-sha>` to choose another comparison point. A change to a `@c2n/core` module or an icon set runs the suites of every package that loads it, directly or through another package (the test server resolves sibling packages to source); a core module also counts for the core modules that import it. Changes to Playwright infrastructure, Sass, shared config, the selection script, `pnpm-workspace.yaml` or `component-tests.yml` run every suite, and so do the root `package.json`, `pnpm-lock.yaml` and core's `package.json` when the change can reach the installed packages: not when it only adds new lockfile packages or a new core export. If no changed package has a suite, the command exits successfully without starting Vite or a browser.

Playwright starts Vite on `127.0.0.1:4175`, waits for the health page, and stops its server when finished. For repeated local runs, optionally keep `pnpm run test:serve` running; Playwright reuses it outside CI. A conflicting port fails instead of silently choosing another one. To test two checkouts at once, such as a Git worktree, give one its own port with `C2N_TEST_PORT=4176`: on the same port, the second would reuse the first one's server and test its sources. Browser processes are reused across tests, with an isolated browser context/page per test. Override concurrency with `--workers=4` when useful.

## Cached browser runs

For repeated local headless runs, Turborepo can reuse a successful Playwright invocation with the same suite selection, arguments and inputs. It restores the HTML report and test results as well as the successful task status.

```bash
pnpm run test:cached                           # changed component suites in Chromium
pnpm run test:cached packages/components/button/test
pnpm run test:all:cached --project=firefox       # choose explicit suites or projects
pnpm run test:cached packages/components/button/test --force
```

The cache key includes the repository source, test configuration, lockfile, generated package inputs, OS/kernel, architecture, Node runtime and relevant environment. Cold runs use a fresh shared Vite server and fail on flaky retries so a pass after a retry is never cached. Debug, headed and UI modes, snapshot updates, prior-result selection, timing benchmarks and custom browser/report configurations run directly. `--force` refreshes the exact invocation. The regular `pnpm test`, `pnpm run test:all`, and direct Playwright commands remain available for fresh validation. CI continues to run its browser suites with the existing browser binary and build caches.

## Unit tests

Node 24's `node:test` and `node:assert/strict` run the DOM-free core and component logic, repository scripts, docs utilities, lab, tooling packages and example application unit tests. JavaScript and TypeScript `*.test.*` files in the source/test roots listed by [`scripts/run-unit-tests.mjs`](../scripts/run-unit-tests.mjs) are discovered automatically. Playwright's `*.spec.ts` files and generated directories are excluded.

```bash
pnpm run test:unit                         # complete unit suite, cached by Turborepo
pnpm run test:unit --test-name-pattern=markup # filter by test name
pnpm run test:unit --watch                 # native Node watch mode
pnpm run test:unit:coverage                # cached suite with library coverage
pnpm run test:unit:coverage --force        # refresh the coverage result and cache
node --test scripts/run-changed-component-tests.test.mjs # one file
```

Full unit and coverage runs are root Turborepo tasks. Their cache keys include repository inputs, the lockfile, generated registry and compiled library inputs that unit tests read, the Node version, platform and relevant environment. Filtered runs and watch mode invoke Node directly so they cannot populate the full-suite cache. Pass `--force` to re-execute a full suite.

The previous `test:changed:unit` command aliases the full suite. Package-local test commands remain available for focused tooling or example work. Run `pnpm run build:registry` first if the generated MCP registry does not exist so its registry-dependent tests run as well.

Coverage is collected with Node's native coverage support for `packages/core/src/`, `packages/data/src/` and `packages/components/*/src/`. Tests and declaration files are excluded. Node versions with `--test-coverage-include-all` also report source files that are never imported by a unit test; older Node 24 versions report loaded files. The console and `coverage/unit/summary.md` show the results, and `coverage/unit/lcov.info` contains per-file LCOV data. Unit coverage describes the Node test suite, including uncovered browser-oriented source. Branch and function coverage counts depend on the runtime coverage data available for each file. Playwright verification runs separately. Coverage is informational, with no minimum percentage gate yet.

The pull-request checks and deployment workflow run `pnpm run test:unit:coverage` after building the MCP registry, fail on any unit test failure, and upload the LCOV and Markdown reports as a seven-day artifact. Turborepo restores the LCOV and Markdown files on a coverage cache hit. The wrapper writes the summary to each GitHub Actions job summary after the task completes, including cache hits. `pnpm run check:pr` (including `--fast`) runs the same command and saves its console output with the other check logs.

## AI-native application examples

SDK and WebMCP integration tests belong to their example applications. The booking example exercises app-authored tools, public component properties, native validation, user approval and browser registration cleanup. Release Assistant exercises the AI SDK stream, cancellation, retry and exact-draft approval. Both examples audit interactive states in light and dark themes with axe and keyboard assertions.

```bash
pnpm run build:umbrella
pnpm --dir apps/examples/agent-booking-html run test:browser
C2N_WEBMCP_TEST=1 pnpm --dir apps/examples/agent-booking-html run test:browser --project=chrome-webmcp
pnpm exec turbo run build --filter=@c2n/example-agent-chat-html
pnpm --dir apps/examples/agent-chat-html run test:browser
```

After `pnpm run ui:build`, run the existing consumer fixture for the actual downloadable Agent workspace files. The controlled mode connects each framework to an independent application service, exercising the state/callback contract and keyboard focus recovery.

```bash
BLOCK=agent-workspace pnpm --dir apps/ui run test:blocks
BLOCK=agent-workspace BLOCK_AGENT_CONTROLLED=1 pnpm --dir apps/ui run test:blocks
pnpm exec playwright test -c apps/ui/playwright.config.ts agent-workspace.spec.ts component-markdown.spec.ts
```

## Component Markdown documentation

The MCP registry build generates the complete versioned Markdown documents. Node tests check the MDX conversion and API export, and the reachability and MCP smoke checks verify the links and bundled resources. The docs-site Playwright suite validates every served reference and checks that Markdown actions stay off the pages.

```bash
pnpm run build:registry
pnpm run check:reachability
pnpm exec playwright test -c apps/ui/playwright.config.ts component-markdown.spec.ts
```

## Add a component suite

1. Add `packages/components/<name>/test/scenarios.html` with module imports for the component and any scenario-only dependencies. Set `document.documentElement.dataset.modulesReady = 'true'` after the imports resolve.
2. Add `*.spec.ts` next to it; Playwright discovers it automatically. Import `test` and `expect` from `tests/component-fixture.ts`, then call `renderScenario()` with the markup needed by each test.
3. The shared fixture opens the package harness, waits for module registration, inserts the markup and settles nested Lit components. Use role/name locators, real pointer/keyboard input, observable application results, and retrying assertions. Do not use arbitrary sleeps or dispatch synthetic clicks to test disabled behavior.
4. Cover meaningful states and transitions. Keep application behavior explicit: `c2-button` reflects `selected`; the toggle scenario owns changing it. Complete async scenarios using a control instead of real network requests or timeouts.
5. Add axe scans for representative states alongside explicit keyboard, focus, and ARIA assertions. Axe does not establish complete accessibility conformance. Keep screenshot baselines separate if added later.

The shared Vite configuration maps package exports from `dist/*.js` to their matching source files and maps core `.js` subpaths to source. Add explicit mappings for other entry conventions or generated icon packages before relying on them in new scenarios. Avoid importing all components in a global test entry: load only each scenario's dependencies.

Playwright transpiles tests without type-checking; `pnpm run test:type-check` checks the test infrastructure and scenario TypeScript separately from published package declarations.

## Styling-contract verification

`pnpm run check:style-contracts` audits publishable source declarations, checked-in manifests, compiled Sass consumers and fallbacks, reviewed dynamic mappings, inspector registration, and case coverage. It exits `1` while a contract or case is missing, `2` for an invalid input, and `0` only when static readiness is complete. Its concise sorted diagnostics name the tag, exact variable, category, source, state, and target; use `pnpm run check:style-contracts --json` to retrieve every failure in deterministic machine-readable order, including those past the first 50 human-readable lines. `missing-case` means observable browser evidence has not yet been supplied, whereas `unused-property`, `undocumented-consumer`, or `default-mismatch` points to a component contract defect to investigate.

`pnpm run test:style-contracts --project=chromium` runs the current target-effect cases. Each case must observe the intended computed declaration, geometry, pseudo/slotted/delegated target, or programmatic output—not merely echo the custom property on its host. The registry in `scripts/data/style-contract-cases.json` gives each case an exact `(tag, name, state)` identity and a context with enough markup, data, dimensions, and settling condition to make it observable. Static readiness and browser startup validate the same reviewed registry, including supported browsers and reset mode. Context `stateSetup` sets required attributes, while `dimensions` applies and verifies target sizes before baseline capture. For a state the case target cannot enter itself, the context names the element that drives it: `hoverTarget` hovers it, `focusTarget` focuses it programmatically (so `:focus-visible` and focus-driven classes apply, as for a checkbox's hidden input or a text field's inner `<input>`), and `pressTarget` hovers it and holds the primary mouse button down for the whole case (`:active`). Pseudo-style cases name `pseudo: "::before"`, `"::after"` or `"::placeholder"` (rendered only while the control shows its placeholder); geometry and programmatic cases supply `valueSyntax` (a CSS property that validates the custom-property value, such as `width` or `color`). Geometry cases also name `geometryMetric` (`width`, `height`, `x`, `y`, or `area`) so incidental movement cannot prove a size contract. Every case's observed syntax and contrasting value must agree with the published property type, or the case must include a reviewed `syntaxRationale` for a transformation; unresolved `var(...)`, `env(...)`, or `attr(...)` references are invalid test values. Programmatic cases name an explicit rendered `outputProbe` (`canvas-bitmap`, `svg-bitmap`, `image-bitmap`, or `text-content`). Bitmap probes compare decoded pixels, not markup or image URLs, and reject an unobservable image. All assertion kinds check host ownership and a stable before/after/restore cycle; dynamic paths can declare `stabilityWindowMs` to observe delayed or stepped output beyond three animation frames. `slotted-style` must target an element assigned to the tested host's slot; `delegated-style` names the expected `childTag`. Use a valid contrasting value, list the selected browsers, and reset the host property after the assertion. Add every applicable state separately. The generated icon tags are all checked statically; one live icon per set is enough only while its styling path remains shared.

The observable runner also tries an unrelated placebo host-style edit and a second valid value for the selected property. A reviewed case may provide `controlValue` when safe inference has no valid candidate (for example, `justify-content` or `font-style`); both values are checked against the observed syntax and published type in the browser. A mutation observer that redraws merely because the host style changed or the property exists cannot establish the property effect. Computed-style, text, canvas, image, and SVG targets must be rendered; bitmap targets also require positive rendered width and height even if intrinsic pixels change at zero CSS size. If a bitmap is hidden but mirrored to a visible public surface, target that visible surface. SVG bitmap capture includes live computed filters, clipping, and transforms before rasterization.

Reviewed non-CSS consumers belong in `scripts/data/style-contract-consumers.json` with an exact source and downstream sink. An exception in `scripts/data/style-contract-exceptions.json` is reserved for a browser-owned or third-party-rendered surface and needs a limitation, user impact, supported alternative, technical reason, reviewer/date, and reassessment date. Ordinary shadow styling is not exempt. Corrected public names have no alias; record the old and new spellings as a `Migration:` note in the component's README (as `packages/components/color-slider/README.md` does) and update every documentation surface.

The full `pnpm run verify:style-contracts` command currently fails closed with exit `2`: the exhaustive Chromium matrix, representative Firefox/WebKit matrix, panel flows, and final ledger are not complete. The counts and known failures when the spec folder was retired are in [`audit-results.md`](https://github.com/code2nguyen/web-components/blob/0900bc1836c9/specs/004-verify-css-contracts/audit-results.md). Do not use a passing focused case as a release-quality verdict.

For keyboard navigation, destructure the shared `tab` fixture and use `tab()` / `tab(true)` for forward/backward traversal. It uses Option+Tab on macOS WebKit, which otherwise skips buttons under the default OS settings; other browsers use Tab. This sends real keyboard input without modifying system preferences or component tabindex. See [Apple's Safari keyboard shortcuts](https://support.apple.com/guide/safari/cpsh003/mac).

On macOS, Firefox and WebKit follow the platform's key bindings and date formats (Home does not move the caret, WebKit's Tab skips buttons and links), and about 120 tests fail there while they pass on CI's Linux runners. Most were written before the `tab` fixture; some fail because WebKit on macOS does not focus a clicked button, as Safari does not, and those can be real Safari bugs in the component (`c2-flow` had one): `select`, `float-button`, `toggletip`, `master-detail`, `chart`, `state-timeline` and `floating-panel` entries are worth a look before they are taken as test issues. `playwright.config.ts` leaves the tests listed in `tests/macos-known-failures.json` out of a Mac's Firefox and WebKit runs (`C2N_MACOS_KNOWN_FAILURES=run` keeps them). The list only shrinks: fix a test for macOS (the `tab` fixture, `Meta+ArrowLeft` for Home) and remove its entry; never add a test to it.

## CI and scale

`component-tests.yml` runs on pull requests to `develop` or `main` in these jobs:

1. **plan** runs `scripts/run-changed-component-tests.mjs --plan` against the pull request's base commit and prints the suites the change reaches and the browser and shard of every test job. Chromium takes one shard per 15 suites, at most four; Firefox and WebKit, which run the suites about twice as slowly, take one per 8 suites, at most six. Up to 8 suites (most component PRs) stay in one shard per browser. A full run's 16 test jobs, 3 diagnostic jobs and **checks** make exactly the 20 jobs a free GitHub plan runs at once, so jobs of the other pull request workflows still running then wait a few minutes. A manual run plans every suite.
2. **build** runs `pnpm install --frozen-lockfile`, the root build and the umbrella build, and hands the `dist/` and `types/` folders to the test and diagnostic jobs as an artifact. It does nothing else: the test jobs wait for **plan** and **build**, and nothing else holds them up. Turborepo restores the packages whose inputs did not change from the GitHub Actions cache.
3. **checks** runs beside **build**: it builds through the same cache, then type-checks the test infrastructure (`test:type-check`), runs the complete unit suite with library coverage and runs the repository checks (`docs:check`, reachability, publish manifests, app markup, lifecycle, agent docs, the committed-manifest check, the lab and slot-styling freshness checks and the static style-contract diagnostic).
4. **test** runs one job per browser and shard (`test (chromium)`, `test (chromium, 2/4)`, …) with `--shard`, and only the suites. Each job uploads its report and failure traces for seven days.
5. **diagnostics** runs one job per browser beside the test jobs: the style-contract browser diagnostic, and in Chromium the configuration-panel diagnostic. Both steps are `continue-on-error`: a diagnostic failure is reported without failing the run, but a setup failure (install, browser download, artifact) still fails the job.

The test and diagnostic jobs cache the Playwright browser binaries per runner image, Playwright version and browser (the diagnostic jobs save them); on a hit they install only the system libraries (`playwright install-deps`).

CI uses four workers (the runners have four vCPUs), retries a failure once, and fails on a focused test (`test.only`).

Selection follows imports: a component change runs its own suite and the `@c2n/components` suite, not those of the components built on it; a core module or an icon set runs every package that loads it. Shared inputs run everything rather than trying to infer every transitive consumer.

## Benchmarks

Two different things guard table performance, and they are deliberately separate.

`table.perf.spec.ts` runs with every other suite, on all three engines. It asserts _cost_, never wall-clock: a
quarter of a million rows must produce exactly as many DOM elements as a thousand, scrolling must not grow that
window, and a realtime row update must reuse every rendered row element instead of rebuilding the body. Those hold
on any machine, so they can fail the build. Turning virtualization off in the harness fails all six.

`table.bench.spec.ts` measures wall-clock and is skipped unless `C2_BENCH` is set, because the numbers belong to the
machine that produced them:

```bash
pnpm run bench:table            # measure, and compare against the recorded baseline
pnpm run bench:table:baseline   # record the current numbers as the new baseline
C2_BENCH_REPEATS=15 pnpm run bench:table   # more samples on a noisy machine
```

Each case reports the median of seven runs in milliseconds of table work — from the change, through Lit's render, to
the layout it forces, measured in the page so no driver round-trip is included. The run prints a comparison with
`packages/components/table/test/bench/baseline.json`, writes `test-results/table-bench.json`, and fails when a metric
is more than 2.5x its baseline (`C2_BENCH_TOLERANCE` overrides). The tolerance is wide on purpose: this catches a
regression that changes the shape of the work, not the noise between two runs. Metrics whose baseline is under half a
millisecond are reported but not gated, since `performance.now()` is quantized to about a tenth of one.

Re-record the baseline only once a change is understood, and commit it in the same change, so the next run compares
against the version it is meant to.
