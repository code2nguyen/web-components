# AI-native component interoperability implementation plan

Revised 2026-12-19 · Companion to the [AI-native component library roadmap](AGENT-NATIVE-APPLICATION-FRAMEWORK.md).

## Decision

The runtime integration experiments demonstrated that an agent can operate c2n applications through structured tools. The product direction is now focused on component quality, coding-agent knowledge and application-owned integrations. The experiments informed the public component APIs and the example strategy.

Use ordinary web component properties, methods, events, accessible markup and native form behavior for runtime interoperability. Keep AI SDK imports and tool definitions in reference applications. The public library and coding-agent tooling retain their normal architecture.

## Completed prototype research (Phases 0–6)

| Phase | Finding                                                                                                                                                                                                                                            |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | Prototyped browser WebMCP registration and direct tool calls. Verified the experimental browser capability in Chrome.                                                                                                                              |
| 1–2   | Tested explicit scoped control discovery and action execution with fields, buttons, choices, tabs and dialogs. Normal form events and validation matter to integration quality.                                                                    |
| 3     | Verified browser registration, cancellation, namespace collisions, iframe ownership and lifecycle cleanup.                                                                                                                                         |
| 4–5   | Tested 22 component families, 25 gallery cards, a booking example and a task workspace. Found late-upgrade issues involving accordion context and hosted pagination, along with general component interaction requirements.                        |
| 6     | Proved isolated packaging, server-safe imports and all eight framework consumers. The experimental runtime and WebMCP bundle measured 6.8 KB gzipped. 762 Node tests, 81 direct browser cases and seven flagged Chrome cases passed at that point. |

The reusable runtime packages remained unpublished. Their prototype results are historical, and the general runtime integration is retired. The booking example demonstrates the resulting application-owned approach.

## Phase 7 — Migration and cleanup

| Work                                                                      | Acceptance                                                                                                                                                                             |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retire `packages/agents/*` and the experimental core export.              | No published or workspace package depends on the experimental runtime, protocol or transport. Lockfile and release discovery agree.                                                    |
| Remove component descriptor implementations and agent-only gallery cards. | Components use the standard public API; manifests, umbrella and gallery remain consistent.                                                                                             |
| Move the booking tools into the booking example.                          | Explicit booking tools read availability, select a session, fill the native form and request approval before submission. Browser registration is optional and revoked with app access. |
| Remove dedicated bridge tests and CI/cache inputs.                        | Node unit testing, coverage and cached component Playwright suites remain operational. The app has its own integration tests.                                                          |
| Revise guidance and the roadmap.                                          | Developer docs and coding-agent skills direct application developers to public component APIs, example apps and their chosen SDK.                                                      |

Run the root Turborepo build, umbrella build, unit coverage, component tests for remaining component changes, the booking browser suite and the native Chrome booking project. Verify generated manifests, docs reachability, app markup and published package manifests.

### Phase 7 verification

The three experimental workspace packages and their public dependencies are gone. The component descriptors and runtime gallery code have been removed. The booking example now defines four app-owned tools using the public component APIs, optional browser registration and native form validation. The late-upgrade fixes for accordion context and hosted pagination remain in their normal component implementation, with regression cases.

| Verification                    | Result                                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Root, umbrella and tools builds | 437, 440 and 443 successful Turborepo tasks respectively.                                                                  |
| Node units                      | 743 passing, with core and component coverage reports.                                                                     |
| Component browser suites        | 664 passing across Chromium, Firefox and WebKit, including the late-upgrade regressions; 40 existing skips.                |
| Booking browser suites          | Eight passing across Chromium, Firefox, WebKit and flagged Chrome, including the manual workflow and native browser tools. |
| Public package manifests        | All public packages pack successfully; agent packages are absent from release discovery.                                   |
| Bundle size                     | The umbrella is 2431.6 kB gzipped across 310 entries, down from 2447.1 kB during Phase 6.                                  |

The fast pull-request check passed 19 gates, including the registry, unit coverage, reachability, app markup, package manifests and MCP smoke. Its generated-file comparison flags the pending Details and Pagination manifests and the skill workflow against HEAD. These changes remain uncommitted.

The SDK reference apps and reusable AI-facing UI blocks are future product work. The current booking example uses the standard browser API directly and keeps its integration code in its own application.

## Phase 8 — Component quality and knowledge

1. Generate per-component Markdown and copy actions using current manifest and documentation data.
2. Review intent search, component descriptions, public events and methods, accessibility, native form behavior and framework binding examples. Use `@c2n/mcp` readiness reports to prioritize evidence-based gaps.
3. Improve command ranking, tooltip coordination and select keyboard behavior from the component roadmap. Document changes in their normal galleries and reference consumer apps.
4. Verify framework usage through existing examples and the browser test infrastructure. Maintain one documented API for all framework consumers.

### Phase 8 documentation verification

The Markdown documentation milestone is complete in the workspace.

- Generate the authored guide, usage code, full versioned manifest API and a default gallery example from the existing MCP registry build. Preserve the actual import paths and the documented API of companion elements.
- Serve all 268 documents at the component or icon page’s `llms.txt` URL and link them in the global documentation map. Copy Markdown fetches the complete document on demand.
- Expose the same versioned document through `c2n://component-markdown/{id}` for offline MCP clients. Search and component reference responses include the Markdown URL.
- The reachability gate checks the URL, version and public API names against the generated reference. Node tests cover the MDX conversion, API rendering and quote-aware example scanning. The docs-site Playwright suite verifies all 268 HTTP responses and copying the complete table reference.

The deterministic AI readiness run measured 268/268 complete Markdown references. The headline remains 98.4/100 and the existing scoring weights remain comparable. Four targeted improvements reached 100/100: `symbols` (92 → 100), `tabs` (94 → 100), `code-viewer` (95 → 100) and `overflow-list` (97.3 → 100). Usage examples improved from 98.0 to 98.2 and composition knowledge from 99.5 to 99.8. The earlier paid agent-run result is retained; no new model-driven benchmark was run for this documentation milestone.

### Phase 8 command search verification

The command-search milestone is implemented in `c2-command`.

- The default `contains` mode preserves substring filtering and authored order. Opt-in `search-mode="fuzzy"` supports accent-insensitive partial matching, initials and relevance ranking across labels, values and keywords.
- The `scoreItem` property allows applications to provide synchronous scores using the query, command item and app data. `refresh()` recomputes results when external scoring inputs change. Empty queries and `manual-filter` preserve the authored order.
- Manual shadow slot assignment keeps groups together and places rows in the same order used by keyboard navigation, without changing application-owned DOM. Ties are stable and disabled rows are skipped during navigation. With named shadow roots emitted by the current Lit SSR renderer, hydration retains filtering and authored order. The documentation explains how to opt into client-rendered ranked palettes.
- The existing Node unit runner covers relevance scoring. The command Playwright suite passed 60 cases across Chromium, Firefox and WebKit, including ranked geometry and keyboard order, accessibility, dynamic rows, named slots, custom scoring and SSR hydration. The public docs, live gallery and generated component reference expose the new API. The three docs-site Playwright cases passed, including both ranked gallery demos and complete Markdown references. Both new cards were reviewed in light and dark themes.
- The cached unit coverage run passed all 748 tests, with 100% line, branch and function coverage for the fuzzy scorer. Bundle size, markup validation, MCP reachability and smoke checks passed. The full deterministic readiness run retained the command score of 98.9/100, all 268 complete Markdown references and the library headline of 98.4/100.

### Phase 8 tooltip verification

The tooltip coordination milestone is implemented in `c2-tooltip` and applies automatically to the tooltips inside `c2-icon-button`.

- The first hover waits for its configured `delay`. Subsequent hover hints in the same document can open immediately while a hover hint is visible and during a configurable `skip-delay` interval (300 ms by default) after it closes. Setting `skip-delay="0"` opts an individual tooltip out in both directions. The normal delay returns after the interval expires.
- Hover handoff releases the previous hint's hide grace period when it is no longer hovered or focused. The bubble remains hoverable, keyboard focus retains its own timing, and programmatic opens do not enter the shared hover delay state. Escape and target presses dismiss the current hover hint and clear its shared interval.
- The coordinator uses a document-keyed weak map and releases entries on disconnect, retargeting and close without a shared timer. This includes icon-button shadow roots and keeps separate documents independent.
- The existing Playwright tooltip and icon-button suites passed 96 cases across Chromium, Firefox and WebKit. New deterministic clock tests cover first hover, handoff, expiration, configurable duration, opt-out, focus, programmatic opens, Escape and press, dynamic target removal, and timing across shadow roots. The three docs-site Playwright cases passed, covering both live tooltip demos and all generated component Markdown references. Both new gallery cards were reviewed in light and dark themes.
- The full deterministic readiness run retained all 268 complete Markdown references, the tooltip score of 100/100 and the library headline of 98.4/100. The unit coverage run passed all 748 tests. The bundle grew by about 0.6 kB gzipped through the existing tooltip dependency chain. The scheduler and week-planner entry size budgets were refreshed to the measured values so the bundle-size gate passes. MCP smoke, reachability, markup validation and test type-check also passed.

### Phase 8 select verification

The select keyboard milestone is implemented in `c2-select`.

- A closed single select matches option labels by prefix, ignoring case and accents and skipping disabled or hidden options. Successive keys within 600 ms accumulate; repeated letters cycle through matches. The selection, data, form value and normal events update without moving focus or opening the dropdown. Reopening starts from the current selected option.
- Typing on a closed multiple select opens the list and focuses a match without changing the existing selection. Typing on a searchable select opens and seeds its search field, including app-managed search through the existing `search-change` event. Both preserve Space and Enter activation and disabled, readonly, modifier and IME behavior.
- The reported app-opened WebKit test was failing before ArrowDown because macOS plain Tab skipped the button. Using the established platform-aware Tab fixture, with an explicit assertion that app-opening preserves existing focus, passed three repeated runs. Testing the eight other WebKit exclusions revealed a separate pointer activation problem: WebKit left focus on the document body when the trigger was clicked. Explicit focus transfer for trusted user clicks fixed all eight, so those entries were removed from the known-failure list.
- The existing custom-select, native-select and hydration Playwright suites passed all 174 cases across Chromium, Firefox and WebKit, including the eight formerly excluded cases. Tests cover closed keyboard selection and native form data, timed prefixes, cycling, labels, dynamic options, multiple selection, searchable input, and closing/reopening focus. The three docs-site Playwright cases passed, including the live keyboard examples and all 268 Markdown references. Both new gallery cards were reviewed in light and dark themes.
- The unit coverage run passed all 748 tests. Bundle size, lint, test type-check, documentation, markup validation, MCP reachability and smoke checks passed. The full deterministic readiness run retained all 268 complete Markdown references, the select score of 100/100 and the library headline of 98.4/100.

All prioritized Phase 8 roadmap milestones are complete. Broader component API and interoperability review continues with normal component development. Phase 9 reference blocks and SDK example applications are the next planned product work.

## Phase 9 — AI application examples and blocks

1. Compose an agent chat block from the existing chat, Markdown, citation, streaming and input primitives. Keep the example's conversation state and transport in the app.
2. Compose tool activity, approval and artifact blocks from existing details, steps, buttons, badges, cards and code/document primitives.
3. Build a Vercel AI SDK reference application with app-authored tools, approval and streamed responses. The SDK dependency and adapter code belong inside the example workspace. Evaluate alternative SDK integrations only where they demonstrate new component compatibility.
4. Add a general-purpose component when a repeated interaction requires a reusable primitive. Use the normal foundation, gallery, manifest, MCP and test workflow.
5. Test examples with deterministic model responses and local domain fixtures. Keep existing application form validation and authorization in charge of consequential actions.

### Phase 9 reference workspace verification

- The Agent workspace block in the docs site brings conversation streaming, tool details, approval, activity progress and artifact preview together using the existing c2n chat, Markdown, citation, details, badge, steps, spinner, card, button and code-viewer components. The downloadable HTML, Lit, React, Vue, Angular, Svelte and Astro files accept state and actions from their host application, and use a local preview fixture for standalone exploration.
- The Release Assistant example (`apps/examples/agent-chat-html`) uses Vercel AI SDK 7.1.15 (`ToolLoopAgent`, `DirectChatTransport` and `AbstractChat`) with a deterministic local model. It reads release tickets, drafts a brief and requires human approval before a simulated publication. The app validates the exact draft and approval tool call, prevents duplicate publication, and handles decline, errors, retry, cancellation and reset. The example runs without credentials or network model calls.
- The app owns the SDK and the domain tool code. The block is SDK-independent and is discoverable in the Blocks catalog with checksummed framework source files, a copy action and an AI prompt. The example is linked from the runtime-agents guide and uses the existing example build and test matrix.
- The app passed four Node unit tests and nine Playwright cases across Chromium, Firefox and WebKit. The root unit and coverage suites both passed all 752 tests. Four documentation Playwright cases passed, including source checksums, draft preservation, prompt privacy, cancellation and decline. All eight isolated consumer fixtures passed (HTML, React, Vue, Angular, Lit, Astro, SvelteKit and Next.js), including approval, citation disclosure, retry and decline. The complete Turborepo site build passed all 462 tasks. Lint, markup validation, documentation and hydration checks, MCP smoke and reachability passed. Screenshots in both themes and on a narrow screen were reviewed, including the citation disclosure.

## Phase 10 — Evaluation

Evaluate component discoverability, integration effort, correctness, accessibility, native form state and framework portability. Use measured gaps to drive component, documentation and example improvements. Release through the existing package and documentation process when the work is ready.

### Phase 10 evaluation (2026-12-19)

| Measure                        | Result                                                                 |
| ------------------------------ | ---------------------------------------------------------------------- |
| Headline AI readiness          | 98.4 → 98.7/100 (A)                                                    |
| Component readiness            | 99.3/100, all 268 in grade A                                           |
| Discovery                      | 93.9 → 95.1/100, 94% first and 96% top-three over 94 requirements      |
| Independent held-out discovery | 78.1/100, unchanged (68% first and 88% top-three over 97 requirements) |
| Lab discovery                  | 73.3/100, unchanged over 23 requirements                               |
| Complete component Markdown    | 268/268                                                                |

The full deterministic score was refreshed. The headline also includes the recorded 28/28 agent benchmark from 2026-11-19; no new paid model benchmark was run. Eight additional application requirements were exercised through MCP's installed-package smoke path. All eight found the expected component in the top three (seven ranked first); each exposed its API and Markdown resource. A composed conversation, approval, activity and citation snippet passed `validate_markup` with the correct registration imports. The documentation map links the block, guide and example. Form discovery had missed a request to flag missing mandatory inputs. The revised form intent brings that known requirement and two previously tested phrasings to rank one, with one new requirement added to the 94-case benchmark and the second checked through MCP. The independent held-out score and lab score remain unchanged, so the discovery gain is specific to form requirements rather than evidence of broader improvement.

| Application            | Component integration                                                                                                                                                  | Runtime integration                                                                                                                                                               |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Release Assistant      | Controlled messages, activity, approval and artifact state. The view handles standard component events and restores keyboard focus after transient controls disappear. | Vercel AI SDK owns streaming, model/tool execution and approval continuation; the example maps message parts to view state and validates publication.                             |
| Northline booking      | Public service and appointment values, native contact form values, validation results and modal approval.                                                              | The example registers application tool definitions directly with WebMCP and exposes the same definitions to its direct test client. No model is needed for the tool-flow fixture. |
| Agent workspace export | Each consumer binds the same state and action callback through its own framework APIs.                                                                                 | A second, independent application-owned service exercises the copied files with no model SDK, including cancellation, retry and exact approval ID.                                |

Observed gaps and corrections:

- Booking text contrast failed axe on the selected service, footer and caption in light or dark mode. Stronger existing theme tokens and a readable editorial caption background corrected these failures.
- The Release Assistant and copied workspace lost keyboard focus when a decision button disappeared. The transient decision, stop and retry controls now return focus to the composer; this is verified with native keyboard input and each exported framework's controlled host.
- Filling contact controls by property assignment updated native `FormData` but left previously displayed required-field errors and summary entries stale. The application now emits a normal input event after changed values settle, so the existing field and form components update their validation presentation. The regression checks both the native form values and disappearing errors.

Verification passed 752 Node tests with coverage, 15 Release Assistant browser tests (six accessibility cases), 16 booking browser tests (eight accessibility cases, including native WebMCP), all eight standalone and eight controlled framework consumers, and 50 docs-site browser tests. The complete cached Turborepo site build passed 462 tasks. Markup validation, MCP smoke, reachability and hydration checks passed.

These are application composition, documentation and integration findings. The current component and SDK boundaries support the tested workflows without introducing a public integration package. The held-out and lab discovery scores identify broader search work worth evaluating with fresh requirements; the recorded agent benchmark is historical. Automated WCAG-tagged axe scans, keyboard assertions and screenshots provide representative accessibility evidence, and further manual assistive-technology and additional SDK comparisons remain future evaluation work.

## References

- [Component roadmap](COMPONENT-ROADMAP.md)
- [Repository AI architecture](../agents/ai-architecture.md)
- [Component foundation](../agents/component-foundation.md)
- [Vercel AI SDK UI](https://ai-sdk.dev/docs/ai-sdk-ui/overview)
- [WebMCP browser API](https://developer.chrome.com/docs/ai/webmcp)
