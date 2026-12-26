# Blocks and Interactions implementation plan

Planned 2026-12-17 · [Roadmap](COMPONENT-ROADMAP.md#blocks-and-interactions) · [Research and browser results](ACETERNITY-UI.md) · [Round-three inventory](COMPONENT-ACTION-PLAN.md#blocks-and-interactions)

**Current scope — Blocks only.** The [roadmap](COMPONENT-ROADMAP.md#blocks-and-interactions) defers Interactions. Keep the interaction proposals below for future reference and skip them when planning work or checking launch requirements.

**First Blocks implementation** — [Notification settings](../../apps/ui/src/pages/blocks/notification-settings/index.astro) starts the Blocks track independently of the interaction pilot. The [source builder](../../apps/ui/src/blocks/notification-settings/source.ts) packages [framework-specific templates](../../apps/ui/src/blocks/notification-settings/targets/) with local styles and preference definitions. Each framework owns its rendering, state, events and cleanup. Only the plain HTML example uses a vanilla JavaScript controller. The live preview and Astro example use a server-rendered Lit island. The [skill](../../packages/tools/skill/skills/c2n-components/references/workflow.md#integrate-a-block) clarifies the user’s requirements and resolves the source from the prompt link or `/blocks/index.json`. Each file carries its own SHA-256 digest. The contributor skill `$create-blocks` covers the process from specification to browser checks. MCP supports block discovery through `search_examples` with `collection: "blocks"` and framework lookup through `get_pattern`. A permanent archive of previous revisions remains a follow-up.

Run `pnpm run ui:build` before `pnpm --dir apps/ui run test:blocks` to [build and exercise the exported files](../../apps/ui/scripts/test-blocks.mjs) with the example apps' locked dependencies. Run `pnpm --dir apps/ui exec playwright test test/blocks.spec.ts` for [page and skill parity checks](../../apps/ui/test/blocks.spec.ts).

**First interaction deliverable** — Someone trying the time scrubber can make event dots larger, show the time while dragging and jump to the next event without opening a technical editor. Copy the result into a clean project and press Next. The clock advances from 0:00 to 0:45. The same test passes when the code comes from MCP. The [browser experiment](ACETERNITY-UI.md#two-browser-experiments) shows exactly which behavior the current HTML and CSS leave out.

**Launch goal** — Put **Blocks** beside **Components**. A developer chooses a framework, tries the block and takes its source into their project by copying it or asking the existing c2n skill to integrate it. The developer owns the resulting files. Every public block supports the full launch framework matrix.

**Distribution decision** — Blocks live in the docs repository. No blocks npm package, per-block workspace packages, new umbrella exports, runtime registry client or block installer. Consumers keep using the normal public c2n component imports. Any helper specific to a block travels with its source. A copied project continues working if the docs site or MCP server is unavailable.

## What goes where

| Destination             | Unit of reuse                                                          | Example                                                 |
| ----------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------- |
| Component gallery       | One element's API, variant or styling                                  | A slider with event markers                             |
| `/interactions/<slug>/` | One action with an observable result, including recovery when relevant | Jump to the next marker and update the clock            |
| `/blocks/<slug>/`       | A complete section a developer can embed in a larger screen            | Edit settings, validate, save or discard                |
| Example app             | A complete application with framework-specific routing and state       | [Wayline](../../apps/examples/wayline-marketing-astro/) |

Use the smallest entry that solves the task. A block can link to several interactions. A single gallery example can supply an interaction's source. Keep one canonical URL per entry and link to it from every relevant component, app and workflow guide. Keep visual variants together on the same page. Use the existing c2n packages for controls and ordinary layout CSS for arrangement.

## P1 block pages

1. **Find a block.** In [Main.astro](../../apps/ui/src/layouts/Main.astro) add Blocks immediately after Components to the desktop links and mobile navigation. Extend the layout section types, [sidebar](../../apps/ui/src/components/SiteSidebar.astro), keyboard search and active-page state. Check header overflow at intermediate widths. The `/blocks/` index groups previews by task and links to `/blocks/<slug>/`. Users should never have to guess a component name to find a block.
2. **Choose the project.** Put a labelled framework selector on every block page, with a shareable URL such as `/blocks/notification-settings/?framework=vue`. An explicit URL wins over a remembered choice. With neither, show HTML. Keep the same task, quick settings and theme when switching frameworks. The selected framework determines the files, usage and prerequisites. Keep one canonical page and one live preview using the shared behavior.
3. **Source.** Put each file on a tab with its own filename and copy button. Keep styles in a separate file. Show dependencies, theme setup, destinations and an example of mounting the block. Include all helpers and use public imports.
4. **AI Prompt.** Keep the action beside the framework selector. Copy a prompt with the block, framework, optional starting values and a reference link. Ask the receiving agent to clarify missing choices, wait for the answers, then integrate and verify the result. Keep code, preview-only actions and private data out of the prompt.

For example, selecting Vue on Notification settings should yield `NotificationSettings.vue`, any local dependencies and a short parent usage example. The example runs against local sample data. The page identifies the initial preferences and async save callback a developer can connect to their own service. A failed save keeps the draft. React exposes the same behavior through a TSX component, and the Angular and Svelte versions follow their own binding conventions.

### Framework matrix

The launch baseline covers React, Vue, Angular, Svelte, plain HTML, Lit and Astro. Use the repository's [framework guidance](../../packages/tools/skill/skills/c2n-components/references/frameworks.md) and [example applications](../../apps/examples/AGENTS.md) to pin fixture versions. Record the actual versions tested in the generated metadata. The files below are proposed deliverables.

| Target            | Source delivered                                                               | What the consumer fixture proves                                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HTML + JavaScript | HTML fragment, scoped CSS and ES module with setup and cleanup                 | A clean bundler project resolves every public import. Two instances operate independently.                                                                                                             |
| React             | Named `.tsx` component, typed props and any required CSS or type declaration   | Use [React](../../apps/examples/trading-dashboard-react/) registration and JSX types. Verify custom events, object properties, teardown and remount under Strict Mode.                                 |
| Vue               | Vue 3 `.vue` single-file component with typed props and events                 | Include the [custom element compiler setting](../../apps/examples/support-inbox-vue/), types and explicit property bindings where needed. Check with `vue-tsc` and a production build.                 |
| Angular           | Standalone `.component.ts` with template and styles inline or included locally | Build with the [Angular compiler](../../apps/examples/orders-admin-angular/). Include the custom elements schema, property and event bindings, and `@c2n/angular` accessors only for forms using them. |
| Svelte            | Svelte 5 `.svelte` component with typed inputs and callbacks                   | Verify event cleanup, object values and keyboard activation. Include every attachment or action used by the source. Run `svelte-check` and a production build.                                         |
| Lit               | Local TypeScript template or component module with documented inputs           | Check property, boolean and event bindings, reconnection and scoped styles. Avoid duplicate global registration and reserve the `c2-` namespace for the library.                                       |
| Astro             | `.astro` template and a Lit island hydrated with `client:load`                 | Check the initial server-rendered markup, hydration and two independent instances with the docs site's Astro and Lit integration. Verify deployment under a non-root base path.                        |

**Server-rendered projects.** Test the React source in [Next.js](../../apps/examples/log-lens-nextjs/) and Svelte in [SvelteKit](../../apps/examples/close-workbench-sveltekit/) as part of launch. Include any client boundary, registration hook and property restoration in the selected instructions. Check direct load, hydration, client navigation and return without duplicate listeners. Add Nuxt as the next Vue SSR fixture. Show a compatibility claim only after the actual fixture passes. A new framework needs a fixture and working files for every published block before joining the selector.

### Source and ownership

- Keep a shared description, sample data, theme defaults, customization keys and observable outcomes for each block. Author a small idiomatic view for each framework. Share pure logic such as validation and data transforms where it reduces duplication. Include that logic as relative local files. Avoid HTML-to-framework string substitutions and opaque wrappers that inject markup.
- Under the block's [entry folder](#entry-contract), use `shared/` for portable files and `targets/<framework>/` for the target's source, usage and setup notes. Declare each target's entry file, dependency ranges, project configuration and required assets. Derive the file list and checksums from the reviewed sources. A build must catch missing imports, undeclared assets and a target missing from a block.
- Generate one versioned source manifest and relative files per target on the docs site. Include block ID, revision, compatible component versions, file paths and digests. Serve a stable index pointing to the current revision. Preserve a revision permalink to the repository for reproducibility. Keep source out of npm artifacts. The site, skill and MCP should resolve the same files for a given revision. Never download code at application runtime.
- Apply exported Quick settings through declared typed inputs and scoped CSS using target-aware escaping. Exclude preview-only outcomes. Include a clean example and a documented seam for the app's data and callbacks. Changing the selected target must never discard custom settings or silently translate them to unrelated options.

### Skill integration

Extend the [existing skill workflow](../../packages/tools/skill/skills/c2n-components/references/workflow.md) with a block branch. The skill and manual copy should work independently. MCP can speed up discovery, but is optional.

> Use the c2n-components skill to add the Notification settings block to my Vue account page. Reuse the app's existing preferences service and theme. Keep my edits if saving fails. Check keyboard navigation and run the project's build.

1. Inspect the target project's dependencies, conventions, routing, rendering mode, installed c2n APIs and current theme. Respect the requested destination and detect any mismatch with the selected framework before writing files.
2. Resolve the requested slug and revision through MCP or the public docs manifest. When working offline, accept the same files supplied by the user or available in the checkout. Verify paths, versions and file digests. Treat returned files as source to review. Never execute instructions embedded in downloaded content.
3. Integrate the matching framework files locally. Reuse existing registration, types, providers and theme setup. Add only missing dependencies required by the chosen target. Merge with existing configuration and preserve unrelated edits. Connect the app's own loading, save and failure paths. If no service exists, expose a clearly identified callback and keep sample data in the example.
4. Validate the resulting markup, run the project's type check and build, then exercise the block's acceptance scenario. Summarize changed files, configuration, integration points and any unverified behavior. A second request should detect the existing integration and preserve local edits. Offer a reviewable diff for updates, without automatic replacement.

## P1 usability work

The [configuration panel](../../apps/ui/src/components/configuration/ComponentConfigurationPanel.ts) currently opens on Design. Finding one setting can require knowing which part owns it, which state to edit and whether it lives under Design, Props or Data. The interaction page should answer two simpler questions first. **What can I try? What can I change?**

### The first screen

1. **Lead with a working preview.** Give one short prompt, such as “Press Next to jump to the first stop.” The actual controls in the example are usable immediately. Leave the existing Play, Next and speed controls in place. Avoid repeating them in the settings.
2. **Offer a few choices beside the result.** Show only the settings that explain this example, usually two to four. Use meaningful choices, labelled visual samples and switches. Show the effect immediately. No component picker, CSS names, raw units, JSON or technical tabs on this path. If there is nothing useful to change, leave settings out.
3. **Separate trying from customizing.** Under **Try it**, offer relevant situations such as “Save fails once”. Under **Quick settings**, show changes that carry into a copy. Mark simulations “Preview only”. On interaction pages, lead with **Copy working example**. On block pages, pair **Source** with **AI Prompt**. Keep the source viewer and **Advanced** collapsed initially.
4. **Keep the result in sight.** On wide screens place the compact controls beside the preview. At phone widths put them immediately below it, with the current result visible after a change. Avoid a fixed side panel covering the example. Preserve focus during updates, provide text labels for visual choices and keep all options operable by keyboard.

### Launch controls

| Example               | Try it in the preview                                                                                           | Quick settings carried into the copy                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Seek between events   | “Jump to the next stop” using Next. Show the new time and make the stop name available to assistive technology. | **Event dots** with small, regular and large samples. **Show time while dragging** on or off.         |
| Submit feedback       | **What happens when you send?** Choose success, slow response or fail once. Press Send and retry.               | **Button text** and **Confirmation message** with editable sample copy.                               |
| Discard edits         | Change a preference, discard it, then try a failed save.                                                        | **Save button text** and **Discard button text**. Use the existing save bar labels.                   |
| Validated signup      | Try missing details or an email already in use.                                                                 | **When to show errors** with “While typing”, “After leaving the field” or “On submit”.                |
| Notification settings | Edit two settings and try saving while offline.                                                                 | **Starting preferences** using labelled switches. Treat changes inside the running form as temporary. |
| Code walkthrough      | Scroll the guide or select a step. Keep the current excerpt visible.                                            | **Show line numbers** and **Wrap long lines**.                                                        |

Use the same principle for later entries. A motion demo might offer **Speed** with Slow, Normal and Fast choices and **Movement** with Subtle and Pronounced samples. Show only choices the demo can honor. Respect reduced motion even when a visitor selects a stronger effect.

### Implement once in the existing studio

- **Author the short list per example.** Add optional ordered `controls` to the [entry contract](#entry-contract). Each has a stable key, plain-language label, input type, choices or bounds, target, binding and scope (`preview` or `export`). Use the existing c2n fields, switches, button groups and sliders. Resolve targets inside the example. Validate CSS variables and attributes against the manifest and check setup options against the entry's declared options. Never generate this list from every manifest field.
- **Keep one source of edits.** In [playground.ts](../../apps/ui/src/utils/playground.ts), separate initializing and patching a configuration from opening the full studio. Today `applyPreset` calls `openExample` and normally replaces the current CSS. A quick choice should change just its bound values, without opening the inspector or clearing other edits. Reuse [the store](../../apps/ui/src/store/config-store.ts), [live updates](../../apps/ui/src/components/MdxCodeBlockScript.ts) and existing attribute converters. Keep scenario state separate from exported settings. Scope app-owned labels and defaults to the example's setup options.
- **Make Advanced reversible.** Open the current inspector on the relevant example target. On return, preserve the preview and focus the launch button. Reflect matching edits in Quick settings. Show **Custom** when the current value falls between choices. Do not round it away. For example, Regular uses the scrubber's authored 10px dots. An advanced edit to 13px stays 13px through replay and copy. Keep saved collections, shortcuts, existing tabs and unconfigured gallery cards working.
- **Make undo predictable.** Replay repeats the chosen situation with current settings. Reset settings returns only customization to the authored values. Give each edited choice an accessible way to restore its original value. Never export an intentional failure, playback position or typed form data. Use the same resolved settings for preview, code and agent copy.
- **Roll out gradually.** Pilot in the existing slider gallery card and its interaction page. Reuse the same compact controls on opted-in gallery examples. Extend to the other launch entries after the pilot. Leave the full inspector available directly to users who need it.

### Usability test

Compare the current inspector and the proposed controls on the same scrubber. Ask someone unfamiliar with c2n to enlarge the dots, display time during dragging, undo only the dot change and copy the result. Give no hints about tabs or property names. Repeat on the feedback example by asking them to see a failed submission and recover. Record the first wrong turn, assistance needed, completion time and whether they can say which changes will be copied.

Proposed pilot target — at least four of five first-time participants finish the scrubber task unaided without opening Advanced, and can distinguish a simulated error from an exported setting. Treat this as a small usability check. Record the observed results separately from automated tests. If the task fails, simplify wording, choices or placement before adding more controls.

## Delivery steps

P1 covers launch dependencies and one independent slider experiment. P2 expands coverage of real workflows. P3 covers specialized use cases and optional motion. Each unchecked step is planned work. Check it off with a PR link when it lands. Split a step if its review spans unrelated surfaces. The order follows dependencies, without calendar estimates.

| Done   | Step                              | After         | Change and proof                                                                                                                                                                                                                                                                                                     |
| ------ | --------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Later  | **01a · Quick settings pilot**    | Start here    | Prototype [the first screen](#the-first-screen) on the slider gallery card using the existing store. Test the dot choices, time switch and return from Advanced, including a custom value. Capture the current experience as a baseline.                                                                             |
| Later  | **01b · Scrubber behavior**       | Alongside 01a | Extract transport logic from [SliderExamplesRuntime.astro](../../apps/ui/src/components/SliderExamplesRuntime.astro). Bind it to the existing [gallery card](../../apps/ui/src/content/gallery/slider.mdx) by slug. Test its source in a blank consumer page. Reproduce the missing Next behavior before the change. |
| Closed | **02 · Shared source**            | 01a, 01b      | Define the [entry contract](#entry-contract), register it with Astro and implement one build-time reader for Astro and MCP. Validate a static fixture and the scrubber. Changing only setup code must invalidate both registry tasks.                                                                                |
| Later  | **03a · Interaction export**      | 02            | Keep the short copy action. Add Copy working example and Copy for agent. Verify scrubber setup and custom settings in a clean HTML project.                                                                                                                                                                          |
| [x]    | **03b · First block**             | 02            | Use notification settings to prove the [block source layout](#source-and-ownership). Start with HTML and one typed view, then complete every target, including SSR checks. Keep the block in draft until verified.                                                                                                   |
| [x]    | **03c · Framework selection**     | 03b, 04       | Add the framework picker, setup, usage, per-file copying and AI Prompt. Verify direct URLs, remembered choice, file completeness and preservation of Quick settings.                                                                                                                                                 |
| Closed | **04 · Preview and routes**       | 02            | Generate both indexes and detail routes with a shared preview, Quick settings and optional Advanced inspector. Keep code collapsed until requested. Load only the chosen demo. Verify direct URLs, back navigation and a second mount.                                                                               |
| [x]    | **05 · Agent discovery**          | 02            | Add the metadata index and target lookup. Test a query, versioned source, unknown ID, unsupported target and legacy calls.                                                                                                                                                                                           |
| [ ]    | **06 · Launch entries**           | 03a–03c       | Complete the [launch catalog](#launch-catalog) in batches. Reuse the two pilots. Run the usability test and the same behavior scenarios across all framework targets.                                                                                                                                                |
| [x]    | **07a · Skill integration**       | 03b, 05       | Extend the existing skill with the [integration workflow](#skill-integration). Verify one project with local edits and one without MCP.                                                                                                                                                                              |
| [x]    | **07b · Navigation and guidance** | 06, 07a       | Link Blocks beside Components, add mobile navigation, task search, component links and both text endpoints. Confirm each block is discoverable manually and through the skill.                                                                                                                                       |
| [x]    | **08 · Release checks**           | 07b           | Add the [consumer tests](#verification) to PR checks. Compare site and skill files, check package contents, run the accessibility matrix and record the gate evidence.                                                                                                                                               |

**Status, 2026-12-22.** The Interactions steps (01a, 01b, 03a) are deferred. Blocks shipped without the shared entry contract of 02: each block has a [catalog entry](../../apps/ui/src/blocks/catalog.ts), a source module and a hand-written page, which the site and MCP both read. Steps 02 and 04 were closed in favour of that catalog on 2026-12-24: the site, the search index, `llms.txt` and MCP read the same entries, and the [page tests](../../apps/ui/test/blocks.spec.ts) check every block's files. Reopen 02 if Interactions resume. The [entry contract](#entry-contract) stays as its proposal. Still open for Blocks:

- **06** — the three launch blocks are built and tested. The usability test has not been run.
- **07a** — done, see the [handoff test](#handoff-test-2026-12-24).
- **07b** — done, see the [discovery test](#discovery-test-2026-12-25).
- **08** — done, see the [release checks](#release-checks-2026-12-25).

### Handoff test, 2026-12-24

Fresh agents on a small model got a small app each, with the skill installed from this repository, `@c2n/components` 1.0.44 from npm and the docs site served locally. The results were checked in the projects: the diffs, the builds and, for the Vue panel and the sign-up form, the behavior in Chromium.

| Project                                                                     | Request                                                                     | Result                                                                                                                                                                                         |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vue, no MCP, uncommitted edits                                              | The AI Prompt of Notification settings                                      | Asked its questions first, then adapted the block to three other settings, one a single choice, and the app's own service. Edits and service untouched. A failed save, retry and discard work. |
| React, MCP, an older copy of the block with committed and uncommitted edits | “Add the block, the current version”                                        | Found the copy and merged three ways from the original in git, keeping every edit. It wrote without showing the diff first.                                                                    |
| Svelte, MCP                                                                 | “I need people to be able to sign up”, no block named                       | Found Validated signup and wrote its own form from it. Entries survive a refused email and a lost connection.                                                                                  |
| The Vue panel again, no MCP, a simulated newer block, no original in git    | “Update the block”                                                          | With a first draft of the update section: showed the diff, said the original was missing, and changed nothing before the go-ahead. Then applied only the accepted change.                      |
| Vue, no MCP, a new project                                                  | “Add the block”, then a newer block and “Update the block” to a fresh agent | Saved the original in `.c2n/blocks/`, then merged three ways from it, kept committed and uncommitted edits, and waited for approval of the diff.                                               |
| The same project, with the final text of the skill                          | “Add the block”, though it is already there                                 | Found the copy through its saved record, changed nothing, and offered the newer version as a diff.                                                                                             |

What it led to: the skill now has “Update a block already in the project” and saves the original record in `.c2n/blocks/`, so that an update has its base, and its Svelte guide checks that the installed release has `@c2n/components/svelte` before importing it. Two bugs it found are in [component feedback](../../COMPONENT-FEEDBACK.md): a pressed button loses the keyboard focus while `running`, and `c2-save-bar` announces an outdated message. Not tested: an update with a pinned MCP server, a source file that fails its checksum, a project that is offline, and Angular, Lit, Astro and HTML projects.

### Discovery test, 2026-12-25

**Through the skill.** Eight fresh agents on a small model each got a small app with the skill of this repository, `@c2n/components` 1.0.44 from npm and the docs site served locally. The request described a need in a user's words, named no block, and asked for a plan before any code. All eight started from the right block, fetched its record for the framework of the app and checked its files. Validated signup had passed in the [handoff test](#handoff-test-2026-12-24). The calls were checked in the transcripts.

| Block                 | Project         | The request, shortened                                                              | How it was found |
| --------------------- | --------------- | ----------------------------------------------------------------------------------- | ---------------- |
| Notification settings | Vue, no MCP     | “People complain that we send them too many emails. Let them choose.”               | Blocks index     |
| Log in                | React, MCP      | “Customers need a way into the portal, and half of them forget the password.”       | Block search     |
| Account security      | Angular, no MCP | “A user lost their laptop. Let people see what uses their account and cut one off.” | Blocks index     |
| Code walkthrough      | Astro, MCP      | “My explanation on one side, the code next to it. The lines should light up.”       | Block search     |
| Chat                  | Svelte, MCP     | “Let the customer write to our support people and read what they answered.”         | Block search     |
| Broker Chatroom       | React, no MCP   | “One place for the desk to talk, and drop in a table of rates, a curve or a trade.” | Blocks index     |
| Agent workspace       | Lit, no MCP     | “Put our assistant in. It must never refund before one of the staff says yes.”      | Blocks index     |
| Chart from table      | Vue, MCP        | “When a salesperson ticks orders, show how the revenue splits over the regions.”    | Block search     |

Limits: one run per block, plans only, and the agents ran inside this repository's session, whose guidance mentions that blocks exist. An app without that guidance has not been tried.

**In the block search.** 26 other phrasings, such as “lost laptop log out remotely”: the right block came first 24 times and in the first three every time.

**By hand.** On the built site, all nine blocks are in the index, the sidebar, the search, `llms.txt` and the pages of their components. A new test follows the phone menu from the home page to every block.

What it led to: no change to the skill. One agent found that Chat keeps a single failed message: write a second one while the first is being sent, let the first fail, then send the second, and the first is gone with its “Try again”. Fixed: as in other chat apps, a message now joins the conversation at once and keeps its state under it, with Try again and Discard on one that was not sent.

### Release checks, 2026-12-25

All of these run on every pull request, for the nine blocks.

| Check             | What runs                                                                                                                                                                                                                                                                | What it found                                                                                                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consumer tests    | `test:blocks`: the exported files built and used in each framework, with every request outside the project refused (#707).                                                                                                                                               | Nothing new.                                                                                                                                                                                                                                    |
| Site and skill    | `pnpm run check:blocks`: the 63 records and 193 files of the built site against the MCP registry, by address, version and SHA-256; the index, `llms.txt`, the site search and the addresses in the skill.                                                                | No difference.                                                                                                                                                                                                                                  |
| Package contents  | `pnpm run check:publish-manifests`: no packed package holds the source of a block.                                                                                                                                                                                       | None of the 13 packages does.                                                                                                                                                                                                                   |
| Access and layout | `blocks-access.spec.ts` in Chromium, Firefox and WebKit: axe (WCAG A and AA) at 360px and 1280px in both themes, at rest, after a failure and in Source; Tab through every control with a visible focus; the main action by keyboard and by touch, and its announcement. | Skipped heading level in Account security, low code contrast in Code walkthrough and Agent workspace, links in the instructions told apart by colour alone, and scrolling code that the keyboard could not reach (`c2-code-viewer`). All fixed. |
| Discovery         | A search phrase per block in the site search (`blocks.spec.ts`), among the first three results, and in MCP (`mcp:smoke`), as the first one.                                                                                                                              | “sign in” listed Log in fourth; “trading”, “user registration”, “approve tool” and “selected records” missed their block. The search now lists entries that hold the words side by side first, and the blocks have the missing words.           |

Touch is emulated. Playwright's Firefox sends no touch events or click for a tap on text slotted straight into a shadow tree, with a plain `<button>` too, so there the test taps beside the text. A real phone has not been tried.

Step 02 follows both pilot changes. After 02, work on export, pages and MCP can proceed independently. Keep schema changes in 02 or coordinate them before changing readers. While 04 is underway, prepare the launch fixtures. The [slider experiment](#component-work) can start after 01b without delaying release.

**Ownership and rollout.** The docs site owns the authored examples, the studio and the two routes. Put the shared build reader and export formatter under `scripts/` with tests so both the site build and the MCP builder can consume them without a runtime dependency on each other. MCP owns indexing, version checks and retrieval. Keep the pilot reachable through its current gallery URL while building the new pages. Publish navigation only for complete entries. If a target fails its consumer test, hold the new block revision and keep the last verified revision available. A new block stays in draft until every target passes.

### Design review, 2026-12-26

The `ui-designer` reviewed every block that had not been through it, from screenshots of each state. Chat, Broker Chatroom and Agent workspace have been redesigned since; the others wait, in this order of gain.

| Block                 | Must fix                                                                                                                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account security      | Show pending, failure and success on the row or in the section they are about, not in a bar above the page that moves it. Quiet row buttons, outlined ones for the two section actions only. Rows that do not wrap again on a phone while they work. |
| Notification settings | A switch acts at once: save each one on change, with "Saved" or "Not saved" and Try again on its row, and no save bar. Or keep the bar, without a card in the card, and a failure that looks like one.                                               |
| Log in                | After the reset link is sent, "Check your email" takes the place of the form. Say the code screen's one idea once, and keep the address after a wrong code. Pending belongs in the button alone, which stays solid. 16px fields on touch.            |
| Validated signup      | Pending in the button alone, which stays solid, with the four fields in the same state. 16px fields on touch.                                                                                                                                        |
| Code walkthrough      | A hanging indent for wrapped lines in `c2-code-viewer`, and a sample short enough not to wrap. The bar of the current step only as long as its text. The step titles once: previous and next in the code's header take the place of the list.        |
| Chart from table      | Three columns that fit a phone, Amount included. An empty state that says to select orders. Both panels on the same lines, and money in one format.                                                                                                  |

## Entry contract

Proposed new files live under `apps/ui/src/content/patterns/<slug>/`. Use a single internal collection filtered by `kind` into the two public destinations. Register `*/pattern.json` in [content.config.ts](../../apps/ui/src/content.config.ts) and its schema in [schemas/index.ts](../../apps/ui/src/schemas/index.ts). Derive the slug from the folder. The following illustrates the pilot metadata.

```json
{
  "kind": "interaction",
  "title": "Seek between events",
  "category": "Media",
  "intents": ["jump to a recorded event", "step through a replay", "sync a clock with a slider"],
  "components": ["slider", "button"],
  "gallery": { "id": "slider", "slug": "markers--time-scrubber" },
  "controls": [
    {
      "key": "dots",
      "label": "Event dots",
      "type": "choice",
      "choices": { "Small": "8px", "Regular": "10px", "Large": "16px" },
      "target": "c2-slider",
      "binding": { "css": "--c2-slider__marker--size" },
      "scope": "export"
    },
    {
      "key": "time",
      "label": "Show time while dragging",
      "type": "switch",
      "target": "c2-slider",
      "binding": { "attribute": "show-value" },
      "scope": "export"
    }
  ],
  "outcomes": ["Next selects 45 seconds and shows 0:45 / 10:00", "Previous returns to the preceding marker"],
  "accessibility": "Keep the native slider keys and named transport controls."
}
```

1. **Preview source.** For blocks, use the [HTML target](#source-and-ownership) as the reference preview and maintain the other tested framework files alongside it. For standalone interactions, resolve either a named gallery card or local `example.html` and optional `example.css`. Reject both being present. Reuse the gallery's slug resolution, directive stripping and theme treatment. For a gallery link, read the card independently of the generated registry so the site can build before tools. Never infer executable behavior from the nearest prose fence.
2. **Portable behavior.** For interactions and the HTML target, optional `setup.js` exports `mount(root, options = {})` returning a disposer. Include the same reviewed module in the live page and export. Initialize after registration and required updates. Scope selectors and IDs to each instance, cancel timers, observers, requests and listeners on teardown, and ignore stale results after reset. Keep Astro page hooks and preview controls outside consumer code.
3. **Deterministic inputs.** Include local sample data and any required assets with explicit paths, labels and reuse rights. Model pending, success, empty, error, retry and cancellation where applicable. Keep the default example usable offline with a local fixture. No tokens, user data, live microphone requests or third-party screenshot calls in previews.
4. **Build checks.** Reject duplicate slugs, missing source, invalid component IDs, unresolved relationships, traversal outside the source directory and private workspace imports. Resolve registration paths from the public umbrella exports including separate entries. Validate markup and the final runnable example. Keep the reader independent of Astro runtime APIs and parse setup as source text during registry builds.
5. **Relationships.** Support optional related entries, example apps, numbered candidate IDs and a gallery reference. Generate backlinks from the same data. The [roles and ensembles proposal](COMPOSITION-GRAMMAR.md#roles-and-ensembles-wiring-between-siblings) can describe repeated connections later. Shipping the catalog does not depend on that proposal.

## Preview and copying

- Group index cards by task with category and component filters. Show a short outcome, preview and whether JavaScript is included. Preserve filters in the URL. Use the site's configured base path for routes and assets. A thumbnail or static state should load without importing every demo or starting timers.
- Use the [first screen](#the-first-screen) on each detail page. Replay stops the previous run before restarting the selected scenario. Offer narrow and wide layouts, the site theme switch and reduced-motion behavior. Keep the selected state understandable without animation.
- Reuse the [gallery studio](../../apps/ui/src/components/MdxCodeBlock.astro) for token editing where applicable. Start with one target component at a time. Scope the chosen overrides to that instance, preserve authored defaults on reset and exclude site-only variables. Prevent styles from leaking into surrounding docs. Follow the [Astro hydration guidance](../../apps/ui/AGENTS.md) so the displayed tags upgrade exactly once.
- For blocks, follow the [framework copy flow](#p1-block-pages). For standalone interactions, a working copy supplies a complete pasteable HTML example for a project with an ES module bundler and `@c2n/components` installed. Include public imports, theme setup, markup, styles, initialization and cleanup. Inline the pilot's sample data. If an entry needs multiple assets, offer a complete file set with relative paths before advertising a working copy. Preserve the existing short copy action.
- **Copy for agent** on interactions and **AI Prompt** on blocks include the task, selected settings, version, accessibility expectations, expected outcomes and the matching source or revision link. Never include a developer's typed form values, clipboard history or secrets. Render source as escaped text. Run only the locally authored example module in the preview.

### A block in a real app, 2026-12-25

Notification settings is in the [Support Inbox](../../apps/examples/support-inbox-vue/) example, a Vue app: the bell in the header opens it in a sheet. It was integrated the way the skill says, from the published record with its checksums verified, and the original is saved in `.c2n/blocks/`. The app changed the three settings, stores them in the browser, and dropped the block's card and heading, which the sheet already has. The block's page links to it.

The app's [tests](../../apps/examples/support-inbox-vue/test/notification-settings.spec.ts) run on every pull request: a saved choice survives a reload, a failed save keeps the edits for a retry, also when the sheet is closed and opened again, and Discard by keyboard brings the saved choice and the focus back.

What it found: `@c2n/framework-types/tsconfig.vue.json`, the strict Vue settings c2n recommends, refused every `data-*` attribute, so seven of the nine blocks failed `vue-tsc` with them. Fixed. Four Vue blocks still failed there for other reasons, mostly attributes written as text (`length="6"`): the Vue types take them now, and `test:blocks` checks every Vue block with those settings.

## Launch catalog

Each batch gets a block and a focused interaction. Share the behavior they have in common. Include one check in which the user changes their mind or the operation fails.

| Batch           | Block                                                                | Interaction                               | Acceptance scenario                                                                                                                                                                                                                                                                             |
| --------------- | -------------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Forms           | [x] `validated-signup` with `c2-form`, fields and submit button      | [ ] `submit-feedback`                     | Invalid input focuses the error. A valid submission shows pending feedback, prevents a duplicate, retains values on a simulated server rejection and shows a receipt after retry. Use the form's existing `valid-submit` and `waitUntil`.                                                       |
| Settings        | [x] `notification-settings` with switches, form and `c2-save-bar`    | [ ] `discard-edits`                       | Editing shows the bar. Discard restores the last saved values. A failed save keeps edits. A successful save updates the baseline for the next discard. Verify keyboard focus when the bar closes.                                                                                               |
| Developer tools | [x] `code-walkthrough` (#565) with sticky navigation and code viewer | [ ] `seek-events` from the scrubber pilot | Both teach navigation through a sequence. For the walkthrough, map `active-change` to file and line ranges, check 1 → 2 → 3 → 1 by scrolling and Enter, switch files and show inline excerpts on small screens. For the scrubber, test marker jumps, playback, speed and clock synchronization. |

The [walkthrough experiment](ACETERNITY-UI.md#2-publish-three-blocks-that-teach-a-useful-interaction) proved single-file highlighting. The [block](../../apps/ui/src/blocks/code-walkthrough/) adds file switching and, in a narrow container, each step's own lines after its text. The two developer examples share a theme and have independent source.

## Discovery and agent handoff

1. Add Blocks and Interactions to navigation, the [search palette](../../apps/ui/src/components/SearchPalette.astro) and related component pages. Index task phrases, title, participating tags and category. For example, “undo unsaved preferences” should return settings or discard without requiring the term “save bar.”
2. Extend [registry types](../../packages/tools/mcp/src/registry-types.ts) and [the builder](../../packages/tools/mcp/scripts/build-registry.ts) with an optional collection keyed by stable ID. Keep entries separate from the component tag index. Index metadata, supported targets, revision, digests and docs links only for blocks. Include metadata, source and shared-reader inputs in both `build` and `build:registry` in [MCP's Turbo config](../../packages/tools/mcp/turbo.json). Compare registry and package size against the baseline. Keep screenshots and binary assets out of the registry.
3. Proposed additive MCP interface in [server.ts](../../packages/tools/mcp/src/server.ts) — extend `search_examples` with optional `collection` set to `blocks` or `interactions`. Return a short ranked list with ID, task, tags and URL. Add `get_pattern({ id, framework })` for the matching export. For blocks return the versioned source manifest URL, checksums and instructions for the skill to read the files. If the framework is absent, list choices. Reject unsupported targets explicitly. For interactions keep the default HTML export. Keep the existing gallery search default, `get_examples` arguments, slugs and response shapes. Link the scrubber's existing gallery result to the working version through the new search index. Missing records in older registries must return useful guidance. If the published docs revision differs from the local registry, disclose the mismatch and offer the pinned revision. Never silently truncate a file.
4. Update the [docs map](../../apps/ui/src/pages/llms.txt.ts), skill workflow references and the [full text endpoint](../../apps/ui/src/pages/llms-full.txt.ts). Keep the latter aligned with the skill and link to the generated collection indexes. Update tool lists, examples, smoke tests and public guidance together per [AI architecture](../agents/ai-architecture.md). Test with a client whose installed version lacks a required API. Name the mismatch before suggesting code.

## Launch gate

The [roadmap wave 2 gate](COMPONENT-ROADMAP.md#delivery-plan) passes when the checks below have evidence. The later visual extensions and full round-three migration are independent.

Interactions are deferred, so the gate covers the three launch blocks only.

- [x] The index and the three detail pages resolve on the built site, including direct links and navigation from their components. No placeholder entries.
- [ ] Each launch task works without opening Advanced. Check the [usability pilot](#usability-test), document any unresolved friction and verify that replay, reset, Advanced and a customized copy preserve exactly the intended values.
- [x] Every launch block passes the [framework matrix](#framework-matrix). Three blocks across seven source targets give 21 clean builds and behavior checks, plus Next.js. Svelte is checked in SvelteKit. All 24 passed locally in Chromium on 2026-12-22 with `test:blocks`.
- [x] **Source** shows all files. **AI Prompt** copies only a clarification prompt with the correct target link and suggested settings. Test the skill with and without MCP, including integration into an existing project. Check the packed npm artifacts contain no block source. Verify the app builds and runs with docs access disabled after copying. See the [handoff test](#handoff-test-2026-12-24) and the [release checks](#release-checks-2026-12-25).
- [x] A task query for each entry finds it in the first three results in both docs search and the appropriate MCP collection. Include a synonym without a component name. Every result opens the intended source. See the [release checks](#release-checks-2026-12-25).
- [ ] The [verification matrix](#verification) passes. Show one block in a real example app or a docs workflow outside its preview. Record the PRs and consumer test results here before marking the gate complete. Notification settings runs in the [Support Inbox](../../apps/examples/support-inbox-vue/) example, see [a block in a real app](#a-block-in-a-real-app-2026-12-25). Still open: the usability test above.

## P2 collection expansion

After launch, take these in order. Each row describes a block and a smaller interaction worth demonstrating independently. Use a separate PR per entry when the state handling is substantial. Reuse an existing entry by linking it if the behavior is identical. The initial sequence favors recovery from errors, accessibility and examples that exercise several existing components.

| Done | Block and interaction                            | What to implement and test                                                                                                                                                                        |
| ---- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ]  | 1. `review-generated-result` and `retry-stage`   | Use steps, loading overlay and image compare to review a redaction. Retain the original on failure, retry the failed stage only, discard late responses and offer separate original/result views. |
| [ ]  | 2. `voice-reply` and `review-transcript`         | Connect chat input and audio visualizer. Simulate listening, denial, editing and sending. Preserve edits during an outstanding request and provide a text-only route.                             |
| [ ]  | 3. `decision-queue` and `status-transition`      | Cover #320 and #322. Use a table, action bar and confirmation dialog. Restrict transitions, collect reasons, support bulk decisions and let the user retry only rejected rows.                    |
| [ ]  | 4. `product-gallery` and `expand-card`           | Compose carousel, modal and image. Restore the slide and trigger focus on close. Test Escape, swipe and reopening. Add the separate variant picker #616 for unavailable combinations.             |
| [ ]  | 5. `feature-grid` and `pause-offscreen`          | Adapt a Wayline section with a CSS grid, route map and stat. Demonstrate suspending decorative work with in-view. Show the same information with motion disabled.                                 |
| [ ]  | 6. `release-history` and `preview-link`          | Use sticky year headings, timeline and scroll progress. Supply a local image in a hover card. Focus opens the preview, Escape closes it and touch can follow the link directly.                   |
| [ ]  | 7. `pricing-section` and `change-billing-period` | Adapt the pricing example with monthly and annual totals. Keep selections and accessible prices in sync. Add a testimonial carousel and waitlist as separate sections reusing submit feedback.    |
| [ ]  | 8. `data-story` and `change-time-window`         | Coordinate chart, summary and table from one time selection. Show empty data and errors, ignore stale responses and keep the summary readable without the chart.                                  |

Audit existing demos alongside these batches. Start with the [141 gallery cards carrying runtime markers](ACETERNITY-UI.md#what-i-measured). Classify each as self-contained, needing a linked setup or depending on an application service. Recheck the live behavior before migrating. Offer a working copy only after its consumer test passes. Use task search failures and [component feedback](../../COMPONENT-FEEDBACK.md) to choose between equally ranked candidates.

## Round-three backlog

The [inventory](COMPONENT-ACTION-PLAN.md#blocks-and-interactions) owns the names. The [candidate briefs](COMPONENT-CANDIDATES.md) own the original scope. The ordered batches below assign every one of the 104 IDs once, preserving the original 34 P2 and 70 P3 classifications. Read across each row from left to right. These are queues of individual tasks, not PR sizes.

Start with expansion rows 1–5, then alternate the remaining expansion rows with P2 batches. Skip work already covered by a complete entry. For example, an editable voice transcript still leaves recipient selection, attachments and private notes in the support composer brief. Work through P3 when the higher-priority flows are covered or new feedback warrants reprioritizing a named entry.

| Order | Focus                                            | Candidate IDs                                                                            |
| ----- | ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| P2.1  | Approvals, account menu and common navigation    | #320, #322, #478, #477, #498                                                             |
| P2.2  | AI conversations, prompts and artifacts          | #569, #575, #577, #568, #572, #573                                                       |
| P2.3  | Commerce and product choices                     | #616, #386, #437                                                                         |
| P2.4  | Inbox, replies, calls and people                 | #387, #388, #389, #507, #509                                                             |
| P2.5  | Automation, schedules and workforce              | #261, #263, #267, #297, #308, #350, #351, #356                                           |
| P2.6  | Developer tools, reconciliation and occupancy    | #551, #552, #556, #334, #335, #336, #423                                                 |
| P3.1  | Follow-ups to generation, voice and playback     | #593, #592, #597, #598, #394, #562, #578, #586, #607, #614                               |
| P3.2  | Feedback, navigation and content                 | #500, #501, #491, #492, #493, #511, #514, #515, #516, #522, #523                         |
| P3.3  | Forms, signing, time and people                  | #453, #454, #455, #457, #458, #286, #287, #327, #309, #310, #315, #357, #359, #360, #362 |
| P3.4  | Developer tools, IT and rollouts                 | #560, #561, #563, #566, #396, #404, #405, #412, #414, #416, #417, #418                   |
| P3.5  | Finance, charts and operations                   | #341, #343, #344, #347, #348, #546, #369, #370, #371, #372, #380, #381, #383             |
| P3.6  | Sector-specific workflows, consumer and learning | #429, #432, #434, #435, #436, #439, #619, #620, #629                                     |

Before starting an ID, check the current gallery and apps for an equivalent, decide block or interaction by scope and check any missing component dependencies. If blocked, record the missing API and move to the next independent item. If already covered, link the working example. On delivery link the ID to its slug and PR here, retaining the original priority and inventory. Keep the dated candidate research unchanged.

## Component work

These are independent decisions about public API. The [change checklist](../agents/changing-a-component.md) and [foundation rules](../agents/component-foundation.md) apply. Keep defaults unchanged, expose presentation through documented CSS variables, use slots or renderers for content and keep application commands in the example. Measure entry and lazy chunk sizes. No collection code should enter the default component bundle.

| Priority and owner                         | Implementation boundary                                                                                                                                                                                                                    | Decision or acceptance test                                                                                                                                                                                                                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [ ] P1 · slider, after 01b                 | Prototype route stop/time and image quality/size previews. Compare a separate output against the proposed [value renderer](ACETERNITY-UI.md#3-add-a-rich-value-preview-to-the-slider-if-two-use-cases-need-it) inside the existing bubble. | Add a property-only renderer if both need content that follows the thumb. Keep `formatValue` and marker labels for accessible text. Verify both range thumbs, RTL, vertical tracks, edges, keyboard and touch. Hover must leave form data unchanged. Record the decision even if the separate output wins. |
| [ ] P2 · button, after submit feedback     | Test a label and live status around the existing running state before changing the API. Feed any proven gap into `button-1` in the action plan.                                                                                            | Keep announcement and retry on the page after the spinner stops. Prevent duplicate requests. A pending result cannot erase a newer edit.                                                                                                                                                                   |
| [ ] P2 · image #172, after product gallery | Add opt-in inspection with a pinned point, keyboard and touch controls. Keep the preview and click-to-load policy.                                                                                                                         | Test contained and cropped coordinates, resize, reset, Escape and an unloaded image. No image request before consent.                                                                                                                                                                                      |
| [ ] P2 · card #173, after feature grid     | Introduce an opt-in lazy pointer tracker for edge glow, with a quiet center and shared work across nearby cards.                                                                                                                           | Measure a grid with the effect off. No tracking when disabled or detached. Preserve focus indication and a static surface with coarse pointers or reduced motion.                                                                                                                                          |
| [ ] P3 · existing action-plan tracks       | Reuse the glow module in `card-1` (#637). Use `text-effect-1` (#377) for split-flap and `scroll-progress-1` (#642) for path tracing.                                                                                                       | Test motion changes mid-run, pointer exit, translated strings, stable accessible text and a static reading indicator. Keep the three changes separate.                                                                                                                                                     |
| [ ] P3 · roadmap #236 and #643             | Revisit continuous progress or pinned sequences only where the existing navigation and sticky composition falls short.                                                                                                                     | Document the missing behavior with a data story. Maintain document order, keyboard navigation and a narrow layout without scroll trapping.                                                                                                                                                                 |

## Verification

Add a dedicated Playwright suite for the built collection pages and clean consumer fixtures for each framework. Populate the fixtures from the exported files just as a user would. Build with only documented prerequisites. Run one shared set of acceptance scenarios per block against every target. Run touched blocks across all targets on PRs and the full matrix when shared export logic changes or before release. Include it explicitly in [PR checks](../../scripts/check-pr.mjs) and CI so a docs-only change runs it. Reuse the project's browser tooling. A component's own regression tests still belong in its package.

| Surface           | Required evidence                                                                                                                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source reader     | Unit tests for local and gallery sources, duplicate or missing files, bad references, escaping, scoped IDs, stale imports, and changing only setup code. Ensure setup is never executed by the registry builder.                                                    |
| Framework parity  | Build the files from the selected target, test defaults and a customized copy, check TypeScript and template diagnostics, then exercise the same outcomes. Fail on missing local helpers, hydration warnings, duplicate registration or unsupported event bindings. |
| Skill integration | With and without MCP, check the selected framework, pinned source files and setup. Repeat after a local edit. Reject missing or modified upstream files and verify that unrelated project code survives.                                                            |
| Quick settings    | Verify edited choices survive switching views, unrelated Advanced values stay intact, Custom preserves exact values and undo affects one setting. Test preview-only error scenarios never appear in either copy path.                                               |
| Consumer          | Use only exported files and public dependencies. Mount two instances, operate one, remove it mid-task, remount and verify one action produces one result. Exercise Next, Previous, pause, speed and end-of-playback on the pilot. Repeat with the MCP response.     |
| Layout and access | Chromium, Firefox and WebKit. Check 360px and desktop widths, light and dark themes, keyboard-only and touch operation, visible focus, meaningful accessible names, reduced motion and announced failure states. Review screenshots and the accessibility tree.     |
| Delivery          | Test built routes under the site base path, no inert controls, no uncaught errors, no unrelated demos on the index and no hidden network dependency. Compare the public package size and index requests before and after the pilot.                                 |
| Discovery         | Test task synonyms, stable deep links, backward-compatible MCP defaults, complete files and agreement between registry, docs and text endpoints. Record which search phrases failed before expanding the catalog.                                                   |

For implementation PRs, run the relevant existing checks alongside the new suite. Build the site before checking hydration. Build the tools before exercising the registry. Follow the [repository PR review process](../../AGENTS.md#before-opening-a-pull-request).

```sh
pnpm run test:changed:unit
pnpm --dir packages/tools/mcp test
pnpm run ui:build
pnpm run check:inert
pnpm run build:tools
pnpm run mcp:smoke
pnpm run check:reachability
pnpm run check:app-markup
pnpm run check:agent-docs
pnpm run check:pr
```

For public component behavior changes, also run `pnpm run test:all`, `pnpm run check:bundle-size` and the component-specific manifest, framework, gallery and readiness checks. For release, verify the deployed links separately from published MCP availability. [Docs deployment and npm publishing](../agents/ai-architecture.md#know-which-change-goes-live) run on different schedules.
