---
name: c2n-upgrade
description: Upgrade an application's c2n web components (`@c2n/components` and the other `@c2n/*` packages) to a newer version. Applies the breaking changes, removes the `c2n-workaround`s the new version makes unnecessary, validates the app before and after, and proposes what the app could improve with the new version. Use when asked to update, upgrade or bump c2n or the `@c2n/*` packages, or to check what a new c2n release changes for the app.
license: MIT
---

# Upgrade c2n

Take the app from the c2n version it has to a newer one, and leave it better than a version bump would: **baseline, read the changes, upgrade, migrate, validate, retire workarounds, propose.** Every `@c2n/*` package shares one version, so the whole set moves together.

The `c2n-components` skill holds the rules for writing c2n markup; read it before changing UI code. Facts about components come from the c2n MCP tools or the installed `node_modules/@c2n/components/custom-elements.json`, never from memory. Yarn Plug'n'Play has no `node_modules`: there, print one element's declaration from the manifest with `yarn node -e "for (const m of require('@c2n/components/custom-elements.json').modules) for (const d of m.declarations ?? []) if (d.tagName === 'c2-button') console.log(JSON.stringify(d, null, 1))"`, run from the package that depends on `@c2n/components` (in a workspace, `yarn workspace <that package> node -e …`).

This skill is for an application that installs c2n from npm. In the c2n repository itself, whose `@c2n/*` packages are workspace packages, it does not apply: follow that repository's release documentation.

Work on a clean git tree (or ask the developer how to proceed), and do not commit unless asked: the developer reviews the upgrade as one diff.

## 1. Baseline

Record these before changing anything, in a scratch note you keep for the report:

1. **Versions.** `from`: the `version` in `node_modules/@c2n/components/package.json`, or the `@c2n/components` entry of the lockfile under Yarn Plug'n'Play (and every other `@c2n/*` package in `package.json`). `to`: the version the developer asked for, or the latest (`npm view @c2n/components version`). Stop if `to` is not newer than `from`.
2. **Package manager**, from the `packageManager` field of `package.json` (`pnpm@9.15.0` → pnpm), else the lockfile: `package-lock.json` → npm, `pnpm-lock.yaml` → pnpm, `yarn.lock` → yarn, `bun.lock`/`bun.lockb` → bun. In a workspace, the lockfile sits at the workspace root, above the app. Yarn with a `.pnp.cjs` beside its lockfile runs Plug'n'Play: no `node_modules`.
3. **The components the app uses:** the distinct `c2-*` tags in its markup, e.g. `rg -o --no-filename '<c2-[a-z0-9-]+' src | sed 's/^<//' | sort -u` (search every source root the app has, not only `src`; add tags the app creates from script, such as `document.createElement('c2-…')`).
4. **Workarounds and exceptions:** every `c2n-workaround:` comment (a workaround written for a c2n problem, with its reason) and every `c2n-ignore` (a native element kept on purpose): `rg -n 'c2n-workaround|c2n-ignore'`. Note file, line and reason for each.
5. **Validation:** `npx -y @c2n/mcp@<to> validate <source roots> --format json`, before the packages change. The new version's checker reads the installed (old) components' manifests, so it judges the app against the API it has now, and an old `@c2n/mcp` may predate the `validate` command. Keep the findings: after the upgrade, a finding that was not here is the upgrade's to fix.
6. **Build, type-check and tests:** run the project's own commands and note what already fails, so a failure afterwards is not blamed on the wrong cause.

## 2. Read what changed

```bash
npx -y @c2n/mcp@<to> changes --from <from> --tags <tags from step 1.3, comma-separated>
```

When step 1.3 found no `c2-*` tag, leave `--tags` out: the answer then lists every change. Run the `to` version: it knows the releases an older server does not. The c2n MCP tool `get_changes` (same arguments) answers too when the running server is at least `to`, but a long answer leaves out whole sections to fit (it says which); the command never does. The answer lists, newest first:

- **Breaking changes**, each with its migration note: what changed for an app and what to write instead. Each one that touches the app is step 4's work.
- **Fixes**: a fix to a component the app works around may make the workaround unnecessary (step 6).
- **Features**: new attributes, slots, events, variables and components, the raw material of step 7.

Changes to what every component shares (core, the theme, the package, the framework glue, the icon sets) and every breaking change are always included, whatever the tags: the answer's header says so. The MCP tool takes `tags` as an array (`["c2-table", "c2-select"]`); the command takes them comma-separated.

## 3. Upgrade the packages

1. Set every `@c2n/*` dependency to exactly `to` with the project's package manager (`npm install @c2n/components@<to> …`, `pnpm add …`, `yarn add …`, `bun add …`; never `npm install` in a project another manager owns, which writes a second lockfile), dev dependencies such as `@c2n/mcp` and `@c2n/skill` included. Never leave two c2n versions side by side.
2. Refresh the agent setup: `npx -y @c2n/skill@<to> install`, with the same `--agent`, `--mcp` and `--no-mcp`/`--no-hook` choices the project used (look at which files exist: `.mcp.json`, `.codex/config.toml`, `.agents/mcp_config.json`, `.vscode/mcp.json`, `.claude/settings.json`). It updates the skills, the `@c2n/mcp` version the MCP configuration and the validate hook pin, and the rules block, and leaves the rest of each file alone.
3. The MCP server the agent is running is still the old one until the next session. Until then, use the CLI of the new version (`npx -y @c2n/mcp@<to> validate …`, `… changes …`) and read component APIs from the upgraded `node_modules/@c2n/components/custom-elements.json` (under Yarn Plug'n'Play, with the `yarn node` command above).

## 4. Apply the breaking changes

For each breaking change of step 2:

1. Find every place the app uses what changed: the tag, attribute, property, event, slot, `--c2-*` variable, `::part()` or import path the note names. Search templates, scripts, stylesheets and tests.
2. Apply the migration note. Take every new name from the upgraded manifest or `get_component`; a note that names a replacement is a pointer, not the API.
3. When the app does not use what changed, say so in the report and move on.

## 5. Validate

1. `npx -y @c2n/mcp@<to> validate <source roots>`: fix every error. Compare the warnings with the baseline and fix the new ones.
2. Run the build, type-check and tests of step 1.6. Fix each new failure; when a failure comes from c2n itself (it behaves unlike its docs), keep the app working with a `c2n-workaround:` comment and add it to the report.
3. When the app can be run, check the screens that use the changed components, in light and dark mode.

## 6. Retire the workarounds

For each `c2n-workaround:` comment of step 1.4:

1. Read its reason and find the c2n problem it names: the component and what was wrong.
2. Run the check kept beside it (the test, or the page it names; without one, the documented markup against the real element) on the new version: a workaround whose problem no longer shows is fixed, whatever the changelog says. Then look for the fix: the fixes and features of step 2 for that component, then the upgraded API (`get_component` or the manifest) for an attribute, slot, event or variable that now covers the need.
3. **Fixed:** replace the workaround with the plain c2n usage the `c2n-components` skill describes, delete the comment, and verify the behaviour the workaround protected (the test that covers it, or the screen). A workaround is removed only once its replacement is proven.
4. **Not fixed:** keep it and its comment. If it was never reported, offer to draft an issue with `report_issue` (the `c2n-components` skill's `references/reporting.md`, beside this skill as `../c2n-components/references/reporting.md`, or `get_workflow_guide` `reporting`), with what the check showed in `confirmed` (a bug or gap only while the check still fails; a papercut with what the common case still costs): the developer reviews and submits it.

Do the same for each `c2n-ignore`: if a `c2-*` element now covers the native element kept there (`search_components` with what the element does, or a "Add c2-…" feature in step 2), replace it and remove the comment; otherwise leave it.

## 7. Propose improvements

Do not implement these unless the developer asks: list them so they can choose. Look along these axes, and keep only what applies to this app:

- **Features of the components the app uses** (step 2's features for its tags): app code a new attribute, slot, event or method replaces, such as a hand-written empty state, a manual sort, a custom announcement.
- **New components for hand-rolled UI:** app widgets that a component added since `from` now covers, native elements left as validate warnings, and the `c2n-ignore`s still in place. Check each candidate with `search_components` and `get_component`.
- **Theme:** colours, radii and spacing the app hard-codes on c2 elements that a `--c2-theme--*` token now covers (`get_theme`); component variables set globally where a token does the job.
- **Accessibility and language:** translated messages, announcements, keyboard behaviour the new version adds that the app duplicates or lacks.
- **Variants:** looks repeated across the app that a gallery card or a `generate_variant` class would name once.

For each proposal give: what to change, where (files), why (the benefit for the user or the code), the c2 API it uses, and a rough effort (small, medium, large). Rank them by benefit for effort.

## 8. Report

End with one report:

- `from` → `to`, the packages upgraded and the agent setup refreshed;
- each breaking change: applied (files) or not relevant;
- validation: errors and warnings before and after; build, type-check and tests before and after;
- workarounds: removed (what replaced each) and kept (why, and whether an issue exists or was drafted); `c2n-ignore`s replaced or kept;
- the ranked proposals of step 7;
- anything left for the developer: a new session to load the upgraded MCP server, screens to check by hand, issues to submit.
