---
name: c2n-components
description: Build and theme applications with the `c2-*` web components from `@c2n/*`. Use for ANY UI work in a project that depends on `@c2n/components` or other `@c2n/*` packages — pages, forms, inputs, buttons, dialogs, tables and data grids, dashboards, admin panels, menus, navigation — even when the request does not mention c2n, so that `c2-*` elements are used instead of native HTML elements or hand-rolled widgets. Also use when adopting c2n, mapping `@c2n/theme` tokens, or creating application-owned variants and compositions.
license: MIT
---

# c2n components

Build screens from `@c2n/*` web components with the least code: **theme once, use the tags directly, name what repeats.** The references in `references/` hold the details; read only the one the current step points to.

## Workflow

For a **c2n block** such as Notification settings, follow “Integrate a block” in `references/workflow.md`. When a user pastes the **AI Prompt** text, clarify the requested choices before coding. Use the prompt link when supplied. Otherwise search by task with `search_examples` and `collection: "blocks"`, then call `get_pattern` with the ID and project framework. Without MCP, use the [Blocks index](https://code2nguyen.github.io/web-components/blocks/index.json). Integrate editable source into the app. Blocks have no npm package. When the project already has the block, follow “Update a block already in the project” instead: keep its local edits and show the diff before writing.

1. **Detect the project**: the installed `@c2n/*` packages, the framework, the package manager, and an existing theme or variants directory to reuse.
2. **Find the component** for each need with `search_components` (the need in words, not a guessed widget name), or the gallery's looks with `search_examples`.
   **Prefer specialized c2n components.** Before choosing a generic field, native control or custom composition, check the installed catalog for a dedicated match. Start with `c2-password-field` for passwords (`c2-new-password-field` when people choose one), `c2-search-field` for search, `c2-date-input` for dates and `c2-pagination` for paging (`c2-table-pagination` under a table). Verify the required behavior in the installed version. For a fallback, demonstrate the missing behavior and document it. For example, use `c2-text-field` when number input sanitization would discard an invalid decimal draft.
3. **Read its API** with `get_component` and its markup with `get_examples` before writing the tag. Use `get_api_contract` when you need exact binding names, types or event details. Pass the project framework for registration and binding syntax. Check the source and installed version. When combining elements, use `get_composition` with their tags to check placement, ID references and which element owns shared state.
4. **Theme once**: import `@c2n/components/theme.css` at the app root (or `base.css` alone when the app has its own design tokens, bridged onto `--c2-theme--*`) and set `--c2-theme--*` tokens (`get_theme` before any CSS).
5. **Compose** with plain tags, following the project's own design conventions and, where it has none, the defaults in `references/design.md` (one main action, one level of surface, tokens for every colour, every loading, empty and error state); name a look that repeats as a class, wrapper or variant (`generate_variant`).
6. **Validate** what you wrote with `validate_markup`, then report what you built and ask the developer about anything c2n could improve (`references/reporting.md`): a bug, gap, papercut or missing feature you hit, each workaround marked with a `c2n-workaround` comment.

Without the MCP server, `references/workflow.md` (§2, "Without the MCP server") names the fallbacks: the component catalog to find a package, the installed `custom-elements.json` for its API and the per-component Markdown links in [the documentation map](https://code2nguyen.github.io/web-components/llms.txt) for full usage guidance, `npx -y @c2n/mcp validate` for the check.

## Rules

- In a c2n project, use a `c2-*` element instead of a native control or a hand-rolled widget, even when the request does not mention c2n: `c2-button`, not `<button>`; `c2-text-field`, `c2-select`, `c2-modal`, `c2-table` for a data grid. Keep native HTML only when no component fits, and say so.
- Never invent a tag, attribute, property, slot, event or `--c2-*` variable: use only the names `get_component` or the installed manifest gives.
- Build the child elements a container expects (`c2-tabs` holds `c2-tab`, `c2-dashboard` holds `c2-dash-card`).
- Restyle a component only through its `--c2-<component>__<part>--<property>` variables, on a class or the element. No `border`, `padding`, `background`, `color` or size rules on a `c2-*` host; `::part()` only where `get_component` documents one.
- Import each component through its entry (`@c2n/components/<name>`), not the whole library; install packages with the project's own package manager.
- Name variants and app components with the app's prefix (`app-*`), never `c2-*`.
- Before a `c2n-workaround` comment or a c2n bug report, reproduce the problem against the real element; ask the developer before reporting, and never submit an issue yourself.

## References

| Read                               | When                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| `references/workflow.md`           | each step in detail: MCP tools, gallery looks, fallbacks, conventions, the verify list   |
| `references/theming.md`            | setting tokens, dark mode, bridging the app's own design tokens                          |
| `references/design.md`             | laying out a screen: structure, emphasis, space, text, colour, states, motion, wording   |
| `references/variant-components.md` | a look or a group of components repeats                                                  |
| `references/frameworks.md`         | React, Vue, Angular, Svelte, Astro, Lit bindings; events; server rendering               |
| `references/reporting.md`          | c2n has a bug, a gap or a papercut, or lacks a feature: the workaround and how to report |
| `references/component-catalog.md`  | no MCP server: find the likely component                                                 |

Recipes for common screens name the components to look up and how they fit together: `references/dashboard.md` (KPIs, charts, panels over a time range), `references/forms.md` (validation, server errors, unsaved changes, steps), `references/data-tables.md` (sorting, filtering, selection, bulk actions), `references/connect-data.md` (rows from an HTTP API, CSV and Excel files, imports, server validation) and `references/admin-panel.md` (app frame, navigation, list and record pages). Read the one that matches the screen before step 2.

To upgrade the app's c2n packages, use the `c2n-upgrade` skill.
