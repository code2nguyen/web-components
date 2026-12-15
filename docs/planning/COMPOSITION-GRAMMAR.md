# Composition grammar (design draft, 2026-12-15)

A proposal, not a rule: it records the intent. Where it disagrees with the code or a guidance file, the code wins.

## Why

Agents that use c2n mostly pick the right components. They go wrong in the wiring between them: a `c2-tab` outside
`c2-tabs`, a text field that never joins its `c2-form-field`, a `c2-chart-legend` whose `for` names no chart, a
`primary` attribute on a button that is not in a page header's `actions` slot. What one element expects of another is
the part of the library an agent cannot see.

Today that knowledge exists, but in five places that do not know about each other:

| Where                                                                                                                      | What it says                                                                                                                                | What it lacks                                                            |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `@slotcomponent` / `@internalcomponent` JSDoc (89 source files), read by the CEM plugin                                    | "this tag may appear inside me"                                                                                                             | which slot, how many, whether required, whether anything else is allowed |
| `ComponentEntry.composition` in the registry (`internal`, `slotted`, `usedBy`)                                             | the same list, plus its inverse                                                                                                             | everything above; `get_component` prints it as one line                  |
| `CONTAINER_ATTRIBUTES` in `packages/tools/mcp/src/lib/validate.ts`                                                         | five attributes a container reads off a child                                                                                               | a source of truth: it is kept "in step with the sources" by hand         |
| The core contexts (`@c2n/core/contexts/field.js`, `pager.js`, `app-shell.js`, `swipe.js`) and `@provide` in six components | the runtime protocols: 54 field consumers, the pager, the app shell                                                                         | any trace in the manifest, the registry or the validator                 |
| Prose in `@slot` and attribute descriptions                                                                                | "one form-associated `c2-*` element", "give the chart an `id` and the legend the same value in `for`, and set `legend="none"` on the chart" | anything a tool can check                                                |

The grammar puts this in one place: written at the source, next to the code it describes; extracted by the manifest
pipeline; compiled into the registry; served by `get_component`; enforced by `validate_markup`.

The grammar covers what goes inside what. Most of the wiring on a screen is between siblings, with the application in
the middle: a search field and a table never contain each other, the app listens to one and reloads the other. That
half is covered by [roles and ensembles](#roles-and-ensembles-wiring-between-siblings), further down.

## What the grammar describes

Five kinds of relationship. Each is a JSDoc tag on the element's class, so it lives beside the code and goes through
the pipeline that already carries `@slot` and `@cssproperty`.

### 1. Containment: what an element accepts

```
@accepts [slot] <match> [count] [closed]
```

- `slot`: the `slot="…"` value the author writes on the child, `default` for none. This is the light-DOM contract, not
  the shadow `<slot>` name: `c2-tabs` assigns its `c2-tab` children to an internal `tab` slot itself (manual slot
  assignment), and the author writes no `slot` attribute, so its grammar says `default`.
- `match`: one or more alternatives joined by `|`: a tag (`c2-tab`), a protocol (`protocol:field`, see 3), a native
  element (`native:input`), or `*` for any content.
- `count`: `1`, `0..1`, `1..*`, `*` (the default).
- `closed`: only what the `@accepts` lines of that slot list may go there. Without it the list is what the element
  understands, and other content is still allowed (most slots are open: a toolbar takes anything).

```ts
/**
 * @tag c2-tabs
 * @accepts default c2-tab 1..*
 * @accepts default *            (the panels, matched to tabs by id)
 */

/**
 * @tag c2-table
 * @accepts default c2-table-column *
 * @accepts footer c2-pagination 0..1
 */

/**
 * @tag c2-form-field
 * @accepts default protocol:field | native:input | native:select | native:textarea 1 closed
 * @accepts label-action c2-link-button | c2-button | native:a 0..1
 */

/**
 * @tag c2-select
 * @accepts default c2-list-item 1..* closed
 */
```

`@accepts` replaces `@slotcomponent`; the plugin keeps reading `@slotcomponent` as `@accepts default <tag>` during the
migration, so nothing breaks on day one.

### 2. Placement: where an element belongs

```
@parent <tag> [| <tag>…] [slot]
```

On the child, when the element does nothing outside its container. `c2-tab` belongs in `c2-tabs` or `c2-tab-nav`;
`c2-table-column` in `c2-table`; `c2-chart-series` in a chart. An element with no `@parent` goes anywhere
(`c2-list-item` is both a `c2-select` option and a `c2-list` row, so it lists both).

`@parent` is not derived from `@accepts`: the container says what it understands, the child says whether it can live
without one. `c2-pagination` is accepted by `c2-table` but works on its own, so it has no `@parent`.

A child may sit under wrappers its container tolerates: a framework island around a `c2-list-item`, which `c2-list`
reads up to a fixed depth. `@parent c2-list depth=3` records that limit (`ROW_WRAPPER_DEPTH` in `list.ts`), so the validator follows the same rule as the
component.

### 3. Protocols: what elements share at runtime

```
@provides <protocol>
@consumes <protocol>
```

A protocol is one of the contracts in `@c2n/core/contexts/` (`field`, `pager`, `app-shell`, `swipe`), or a context a
component declares itself (`accordion`, `radio-group`, `selected-tab`). The registry gets a `protocols` table, one entry
per protocol: its description (from the module's doc comment, which already explains each one), its providers and its
consumers.

**These tags are extracted, not written.** The CEM plugin already reads each class's source. It records
`@consumes field` where it finds `new FieldContextConsumer(`, and `@provides <name>` where it finds
`@provide({ context: <name>Context })`. A hand-written tag is only needed when the plugin cannot see the code, and the
build fails when a written tag and the detected one disagree. So the 54 field consumers are in the grammar on day one,
and a new control that adopts the protocol is too, with no one remembering to tag it.

With protocols, containment can say what it means: `c2-form-field` accepts "anything that takes part in the field
protocol", not a list of 54 tags that goes stale with the next control.

### 4. Attributes a container reads off a child

```
@reads <attribute> on <child | descendant> [slot]
```

On the container. This is `CONTAINER_ATTRIBUTES` moved to its source:

```ts
/** @tag c2-app-shell
 *  @reads app-shell-toggle on descendant */

/** @tag c2-page-header
 *  @reads primary on child actions
 *  @reads overflow-priority on child actions
 *  @reads menu-label on child actions */
```

The validator's map is then built from the registry, and the comment asking people to keep it in step goes away.

### 5. References by id

```
@references <attribute> <match> [requires <attribute>=<value>]
```

On the element whose attribute names another element's `id`: `c2-chart-legend` and `c2-chart-tooltip` (`for`, through
`chart-link.ts`) and `c2-button` (`commandfor`).

```ts
/** @tag c2-chart-legend
 *  @references for c2-line-chart | c2-bar-chart | c2-pie-chart | … requires legend=none */
```

`requires` covers the condition the legend's description states in prose: the chart it points at should have
`legend="none"`, or the legend shows twice. A chart family is long, so `match` also accepts `category:chart`, resolved
through the registry's categories.

## In the registry

Additions to `packages/tools/mcp/src/registry-types.ts`. They are optional fields, so `schemaVersion` stays 1 and an
older server reading a newer registry ignores them.

```ts
export interface ElementEntry {
  // …existing fields
  grammar?: ElementGrammar
}

export interface ElementGrammar {
  accepts?: { slot: string; match: Match[]; min: number; max: number | null; closed?: boolean }[]
  parents?: { tags: string[]; slot?: string; depth?: number }
  provides?: string[]
  consumes?: string[]
  reads?: { attribute: string; on: 'child' | 'descendant'; slot?: string }[]
  references?: { attribute: string; match: Match[]; requires?: Record<string, string> }[]
}

export type Match = { tag: string } | { protocol: string } | { native: string } | { category: string } | { any: true }

export interface Registry {
  // …existing fields
  protocols?: Record<string, { description: string; module: string; providers: string[]; consumers: string[] }>
}
```

`ComponentEntry.composition` stays: `build-registry.ts` derives it from the grammar, so `get_component`'s text and every
reader of the JSON keep working.

## Who uses it

**`get_component`.** The Composition section becomes concrete. For `c2-form-field`:

```
Composition
- Put inside (default slot, exactly one): a control that takes part in the field protocol
  (c2-text-field, c2-select, c2-checkbox, … 54 in all) or a native input, select or textarea.
- label-action slot (optional): c2-link-button, c2-button or a link.
- Field protocol: the control gets its label, hint and error from the field; do not set them on both.
```

For `c2-tab`: "Goes inside `c2-tabs` or `c2-tab-nav`. Does nothing on its own."

**`validate_markup`.** New rules. Severity follows what the validator already does with `CONTAINER_ATTRIBUTES`: an error
only where the file shows enough to be sure, a warning where the context may come from another template.

| Rule                    | Fires when                                                                                        | Severity                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `misplaced-element`     | an element with `@parent` has a known `c2-*` parent that is not one of them                       | error; warning when no `c2-*` ancestor is visible in the file |
| `unexpected-child`      | a child in a `closed` slot that no `@accepts` line matches                                        | error                                                         |
| `child-count`           | more children than `max`, or fewer than `min` in a container whose whole content is in the file   | warning                                                       |
| `container-attribute`   | today's `CONTAINER_ATTRIBUTES` check, now driven by `@reads`                                      | as today                                                      |
| `unresolved-reference`  | a `@references` attribute holds an id no element in the file has, or the target is the wrong kind | warning (the target may be in another file)                   |
| `reference-requirement` | the target exists in the file but lacks its `requires` attribute                                  | warning                                                       |

Dynamic markup (a Lit `${…}` child, a React `{rows.map(…)}`) counts as unknown content: it never makes a count or a
closed slot fail.

**`search_components`.** A result may add a "works with" line from the grammar (table → pagination, column; field →
form, form-field), so an agent finds a companion it did not search for.

**Docs site.** The API page renders the same Composition section, from the same registry data.

## How it stays correct

The grammar is only useful if it is true. Three checks keep it so:

1. **Detection cross-check** (build time, in the CEM plugin): a written `@provides`/`@consumes` must match the code;
   every `@slotcomponent` must have become an `@accepts`.
2. **The gallery is the test corpus.** Every gallery card and every docs example must validate with no grammar error.
   A card that breaks the grammar is either a wrong card or a wrong grammar, and both are bugs. This reuses
   `check:app-markup` and the gallery data the registry already has.
3. **Component tests.** A component with `@parent` gets a test that it does nothing (and throws nothing) outside its
   container. One with `closed` gets a test that unexpected content is ignored. These pin the behaviour the grammar
   promises.

## Roles and ensembles: wiring between siblings

The grammar says what an element accepts. It cannot say that a `c2-search-field` narrows a `c2-table`, or that a
`c2-action-bar` follows the table's selection: those elements are siblings, and the application connects them. That is
where an agent needs a suggestion most ("what goes with a table?"), and today the answer is prose in the skill's recipes
(`references/data-tables.md`: "Search and filters above the table → `c2-search-field`, `c2-filter-builder`,
`c2-query-input`, `c2-facet-list` in a sidebar").

### Roles: what job a component does on a screen

`category` stays: one bucket per component, for the docs site's navigation. It is too coarse to choose with (77 of the
components are `Inputs`), and it gives a component one place when it does several jobs.

A role is the job a component does on a screen, not the kind of widget it is. A component has one or more, from a
controlled vocabulary:

| Component         | Roles                                 |
| ----------------- | ------------------------------------- |
| `c2-text-field`   | `data-entry`, `filter`, `inline-edit` |
| `c2-select`       | `data-entry`, `filter`, `setting`     |
| `c2-search-field` | `filter`, `search`                    |
| `c2-facet-list`   | `filter`                              |
| `c2-table`        | `collection`, `selection-source`      |
| `c2-pagination`   | `pager`                               |
| `c2-action-bar`   | `bulk-actions`                        |
| `c2-save-bar`     | `unsaved-changes`                     |

Roles go in the docs page frontmatter next to `category`, `keywords` and `intents` (`roles: ['data-entry', 'filter']`),
where the registry already reads its search data. The vocabulary lives in one file
(`packages/tools/mcp/scripts/roles.json`, beside the registry builder), each role with a one-line definition; the registry build fails on
a role that is not in it, so `filter` and `filtering` cannot drift apart.

**A role needs proof.** A component gets a role only when a gallery card or docs example shows it doing that job, and
the frontmatter names that card (`roles: [{ role: 'filter', example: 'in-a-table-toolbar' }]`, or a card-level
`roles` field). It is the foundation's Proof rule applied to roles, and it is what stops every input from claiming
`filter`.

**Roles do not replace intents.** Intents are measured search phrasing and generalise to new wording; roles say which
slot of an ensemble a component can fill. Search keeps ranking by intents and gets a role filter on top.

### Ensembles: roles plus their wiring

An ensemble is a pattern smaller than a screen: a few roles and how the application connects them. It names roles, not
components, so a new filter component joins every ensemble with a `filter` role the day its role is proved.

```yaml
filtered-collection:
  purpose: A list of records the user narrows with filters, pages through and acts on in bulk.
  roles:
    collection: 1 # c2-table, c2-list, c2-virtual-list, …
    filter: 1..* # c2-search-field, c2-filter-builder, c2-facet-list, …
    pager: 0..1
    bulk-actions: 0..1
  placement:
    filter: collection toolbar slot, or a sidebar beside it
    pager: collection footer slot
  wiring:
    - from: filter (change, search, filter-change)
      via: app state (the filter value)
      to: collection rows | dataSource
    - from: collection selection-change
      to: bulk-actions count
    - from: bulk-actions clear
      to: collection clearSelection()
```

Other first candidates, each already a section of a recipe: `validated-form` (form, fields, error summary, save bar),
`master-detail` (collection, detail panel, close request), `command-surface` (page header actions, overflow, confirm),
`time-scoped-dashboard` (range picker, KPIs, charts over the same range).

Screens (an admin panel, a dashboard page) stay in the recipes, written as a list of ensembles. That keeps the skill on
the side of teaching building blocks: an ensemble is a reusable relationship, a screen is one arrangement of them.

**The wiring names real API.** Every event and property in `wiring` is checked against the manifests of every component
that can fill the role: `filter-change` must be an event of at least the filters that list it, `count` a property of
every `bulk-actions` component. A role whose members do not share an interface is a finding in its own right: either the
ensemble lists each member's event, or the components converge on one (a reason to make filter components agree on
`filter-change`). A renamed event breaks the build rather than misleading an agent.

### In the registry and the tools

```ts
export interface ComponentEntry {
  // …existing fields
  /** Jobs this component does on a screen, each proved by a gallery card or example. */
  roles?: { role: string; example: string }[]
}

export interface Registry {
  // …existing fields
  roles?: Record<string, { description: string; components: string[] }>
  ensembles?: Record<string, Ensemble>
}

export interface Ensemble {
  purpose: string
  roles: Record<string, { min: number; max: number | null }>
  placement?: Record<string, string>
  wiring: { from: string; events?: string[]; via?: string; to: string; members?: string[] }[]
}
```

- **`search_components`** takes an optional `role` (`role: filter`, "pick a date range"), and each result lists its
  roles.
- **`get_component`** adds "Roles: data entry, filter. Appears in: filtered collection, validated form."
- **A `get_ensemble` tool**, or a new `get_workflow_guide` topic per ensemble, returns the roles with their current
  members, the placement and the wiring with the real event and property names.
- **The recipes' "Components" tables are generated** from the ensembles and roles, so `forms.md`, `data-tables.md`,
  `dashboard.md` and `admin-panel.md` stop listing components by hand and stop going stale. The prose steps stay
  hand-written.

## Rollout

1. **Parse and serve.** CEM plugin reads the five tags and detects protocols; `build-registry.ts` writes `grammar` and
   `protocols`; `get_component` renders them. No validator change yet. Migrate `@slotcomponent` mechanically to
   `@accepts default <tag>`, then fix the slots by hand where they are not `default` (table footer, …).
2. **Validate as warnings.** Add the rules as warnings only. Run them over `apps/ui/src`, `apps/examples` and
   `lab/apps`; every finding is a wrong grammar or a real bug. Fix both.
3. **Promote and replace.** Promote the rules the table above marks as errors. Build `CONTAINER_ATTRIBUTES` from
   `@reads` and delete the hand-kept map.
4. **Guard.** Add the cross-check and the gallery corpus to `check:pr`. Add the grammar to the component skeleton in
   `packages/components/AGENTS.md` and the plop template, so new components start with it.
5. **Measure.** Run `mcp:readiness` and a lab round before and after, on the same tasks: count wiring bugs (misplaced
   children, missing protocol wrappers, broken references) in the agent's output. The grammar earns its keep if those
   drop; if they do not, find out why before adding more tags.

6. **Roles.** Add the vocabulary and `roles` frontmatter, proved by gallery cards, starting with the components the
   four recipes name. Serve them from `search_components` and `get_component`. Check on the held-out intent benchmark
   that a role filter helps an agent choose, and that it does not hurt ranking without one.
7. **Ensembles.** Write `filtered-collection` and `validated-form` first, check their wiring against the manifests, and
   generate the "Components" tables of `data-tables.md` and `forms.md` from them. Compare a lab round building those
   screens before and after, counting wiring bugs between siblings (filters not reaching the table, a bulk action
   bar that never closes). Add the other ensembles only if those two pay off.

Steps 6 and 7 do not need steps 1 to 5 and can run in parallel with them. Start the grammar with the relationships the
validator or the docs already describe (tabs, table, form-field, page header, app shell, chart legend), then widen.

## Open questions

- **Who owns the role vocabulary?** It should stay small (30 to 50 roles) and change by review, not by whoever tags a
  component next. A role with one member is a sign it should merge with another or wait.
- **Does a role carry its interface?** If every `filter` exposed the same event and value shape, ensembles could name
  one event per role instead of listing each member's. That is a component API change (converging on `filter-change`),
  so the ensemble check reports the differences first and the decision comes after.
- **Where do ensembles live?** In the skill's references they ship with the skill and stay readable without the MCP
  server; in the registry they are queryable and checkable. The proposal is one YAML source in the skill package,
  compiled into the registry, with the generated tables written back into the references.
- **JSDoc or a file of its own?** JSDoc keeps the grammar beside the code and inside the existing pipeline. A
  `grammar.ts` per package would let TypeScript check the tag names. The detection cross-check covers most of that gap,
  so JSDoc is the proposal.
- **How far does `match` go?** Tags, protocols, natives and categories cover every case found so far. Attribute
  conditions on the child ("a `c2-list-item` with a `value`") are left out until a real case needs them.
- **Framework wrappers.** React and Vue wrappers (`@c2n/framework-types`) render the same tags, so JSX validates as it
  does today. An app's own wrapper component around a `c2-tab` hides the tag from the validator: that is unknown
  content, never an error.
- **Types for Code Mode.** If a typed SDK comes later, the grammar compiles into types (which children a container
  takes), so a type checker enforces what the validator enforces here. The registry shape above is chosen so that is a
  generator, not a redesign.
