# Composition grammar (design draft, 2026-12-15)

A proposal, not a rule: it records the intent. Where it disagrees with the code or a guidance file, the code wins.

## Status

Rollout steps 1 to 5, 8 and 9 are done: 1 to 4, 8 and 9 implemented, 5 measured.

Step 1: the CEM plugin parses the tags and detects protocols (`scripts/cem-plugin-customize/grammar.js`),
`build-registry.ts` writes `grammar` per element and a `protocols` table, and `get_component` prints them under
Composition.

Step 2: `validate_markup` has five new rules (`packages/tools/mcp/src/lib/validate-grammar.ts`): `misplaced-element`,
`unexpected-child`, `child-count`, `unresolved-reference` and `reference-requirement`.

Step 3: `misplaced-element` (an element inside a container its tag does not allow) and `unexpected-child` are errors;
the others stay warnings, and so does a placement with no container in sight. `CONTAINER_ATTRIBUTES` is gone: the
validator builds the same map from the `@reads` lines in the registry, so the attributes a container reads are declared
once, on the container. The `container-attribute` check keeps its rule name, `unknown-attribute`, since that is what
the finding is to an agent.

Step 4, the guards:

- **Every `@slotcomponent` has an `@accepts` naming the same tag**, or its package's build fails. The 33 pairs that
  had none were written with the slot the gallery shows the child in. Four were not the default slot: an avatar in a
  chat message (`avatar`), the menu of a context menu (`menu`), the always-listed rows of an overflow list (`menu`) and
  the links of a navigation menu item (`panel`). The fallback that read a bare `@slotcomponent` as "default slot" is
  gone, since it was wrong for those four.
- **A written `@provides` or `@consumes` that the source already shows is refused**, so a written one always means the
  detection cannot see it. `c2-form-field`'s `@provides field` is the only one.
- **The registry build fails on a one-sided protocol**: a provider nobody consumes, or consumers with no provider.
- **The gallery is the corpus** through `pnpm run check:app-markup`, which `check:pr` and CI already run over
  `apps/ui/src`, `apps/examples` and `lab/apps`: a grammar error there fails the pull request.
- The tags are in `packages/components/AGENTS.md` (syntax, a row in the reference table), the `new-component` skill
  and the slot checklist of `docs/agents/changing-a-component.md`.

Step 5, the measurement. **It found no difference, because there was nothing left to improve on what it measures.**

- **Agent comparison** (`pnpm --dir packages/tools/mcp run readiness:wiring`, results in
  `packages/tools/mcp/readiness/wiring.json`): 14 requirements whose answer is several elements wired together (tabs,
  a table with its pager, form fields, a chart with a legend elsewhere, a page header's actions, a split button, a
  context menu, a dashboard, nested steps, grouped descriptions, a command palette, an app shell with its toggle, a
  tooltip, a chat thread), each built by Claude Code headless with only the c2n MCP server, once against a registry
  with the grammar taken out and once with it. Both arms are graded with the full grammar, on the agent's first draft
  and on its final file.

  |                                | Without the grammar | With it |
  | ------------------------------ | ------------------: | ------: |
  | Tasks using every expected tag |               14/14 |   14/14 |
  | Wiring bugs in the first draft |                   0 |       0 |
  | Wiring bugs in the final file  |                   0 |       0 |
  | Other validator errors         |                   0 |       0 |
  | c2n MCP calls                  |                 109 |     102 |
  | Cost                           |               $6.37 |   $5.99 |

  The zero is not empty: the final files hold 82 and 81 elements the grammar rules examine, and both arms wired the
  hard parts the same way (the legend's `for`, the tooltip's `for`, the avatar and the pager in their slots). The
  difference in calls and cost is one run per arm and within what two runs of the same arm would show.

- **History**: the grammar rules over all 515 versions of every markup file `lab/apps` and `apps/examples` ever held
  (104 commits of agent-written apps): no finding. No wiring bug of the kind the rules catch was ever committed there.
- **Readiness score**: 98.4 before and after (component readiness 99.2, composition 99.5). None of its checks reads
  the grammar, so it could not move.

What this says, and does not. With the current model, the gallery examples and the `@slot` descriptions already teach
the wiring: the grammar did not make a first draft better, because first drafts were already right. So the grammar's
measured value today is as a **guard**, not as an improvement: it found the four wrong slots and the side-nav build
gap in this repository, it holds every gallery card to the tags from now on, and it catches a wiring bug in an
application the day one is written. The comparison does not cover a weaker model, a component with thin examples, or
an application whose containers and children are in different files; it is one run of 14 tasks per arm. The lab
reports name no wiring bug either: their friction is missing capabilities and styling workarounds. That is evidence
for doing the design rules (steps 8 to 12) and missing capabilities before roles and ensembles (steps 6 and 7), which
aim at the same already-solved wiring problem.

Step 8, token drift, is implemented (`packages/tools/mcp/src/lib/validate-design.ts`), as the warning `token-drift`.
The matcher is shared with the gallery rewrite (`src/lib/theme-match.ts`, moved out of `scripts/gallery.ts`; the
registry it builds is byte-identical). A finding needs an exact match and names the `var()` to write.

Running it over the corpus, as the step asks, is what shaped it. The first version reported 63 lines; reading them
gave six things the matcher leaves alone, each for a reason:

| Left alone                                                        | Why                                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| The application's own custom properties, `--c2-theme--*` mappings | defining its tokens is the point of the line (every example app has such a file)           |
| A gradient                                                        | its stops were chosen against each other                                                   |
| Text and background that do not both have a role                  | a dark label on a white veil is a pair; flipping one half makes it unreadable in dark mode |
| A chart variable, a series or segment colour                      | data colours are the chart palette's job, not a role's                                     |
| A literal whose only role does not fit the property               | grey text equal to an outline role would be told to use an outline token: a wrong fix      |
| A radius                                                          | 4, 6 and 8px are what anyone writes; 739 radius literals in the corpus equal a token       |

The draft listed radius and border among the groups; they are out, for the last reason. What remained was real: 3
shadow literals in one example app and 16 literals in the docs (shadows, the accent, the error colour), all replaced
with `var(<token>, <literal>)`, which looks the same in the light theme. One finding is left on purpose,
`--c2-avatar--color: #18181b` on the avatar gallery's pastel card: its background is light through two lightness
variables, not a colour, so the rule cannot see the pair. It is the one known false positive in 983 files. The lab
apps had none.

Not done in this step: the `design` group as a way to switch the rules off together (there is one rule), and inline
`style` attributes and JSX style objects (only CSS files, `<style>` blocks and `css` templates are read).

Step 9, discouraged structure, is implemented: `max=<n>` on `@reads` gives the warning `marked-child-count`, and the
`@avoids` tag gives `discouraged-content`. Both ride on the grammar walk (`validate-grammar.ts`), and `get_component`
prints them ("Set it on at most one.", "Avoid inside: …").

- **The two candidates are tagged, and no more.** `c2-page-header` has `@reads primary on child actions max=1`: its
  code takes the first child marked `primary` and treats any other as an ordinary action, so the limit is the
  component's own behaviour, not a taste. `c2-card` has `@avoids c2-card on descendant`. That one is a judgement, and
  needs the owner's agreement, as the step says: it is the only rule here with no code behind it.
- **A count is made only on content written out in full.** Two branches of a condition, a bound attribute or a
  `v-if` may each carry the mark without both rendering, so they are unknown content, as for the grammar rules.
- **Nothing trips them.** The corpus (983 files, 34 of them with a card) has no finding, the 515 historical versions
  of the lab and example apps have none, and neither do the 28 pages the agents wrote for step 5. Of the 106 hex
  colours in those pages, most are fallbacks inside `var(--c2-theme--…)` and the rest deliberate accents; none equals
  a token. This is the measurement step 11 asks for, and by its own test ("a rule that agents never trip … is
  removed") these three rules have not yet earned their place: they are cheap and correct, and unproven. The evidence
  so far is that the current model follows `design.md` and the examples without them.

What is tagged: 239 elements have a grammar. By hand, 29 `@parent` lines on 28 child elements (a tab, a table column,
a chart series, a menu item, a tree item…), 69 `@accepts` lines, 16 `@references`, 5 `@reads` and 1 `@avoids`. The
rest comes from detected protocols. A slot is `closed` only where the container hides other content: the charts, the
table family, `c2-view-options` and `c2-google-map`.

The review before the pull request read a sample of the tags against the code and found seven untrue, which the
corpus could not show because no example exercised them: `c2-command` draws other content in its list (not closed), a
`c2-step` works on its own (no `@parent`), the depth, heatmap and map charts do not read `c2-chart-series`, and
`c2-matrix-board` draws its own columns. Two rules of the tools came out of it: what a subclass says of a slot
replaces what it inherits for that slot, and a plain wrapper around what a closed slot takes is not reported, since
several containers look through one. A tag is a claim about code, and the corpus only checks it against the examples
that exist: a new tag needs the same reading.

How the tags were checked. The rules run over `apps/ui/src`, `apps/examples` and `lab/apps` (983 files, every gallery
card among them) and report nothing. A mutation run shows that is a real result and not silence: with every `@parent`
pointed at a container that does not exist, the same files give 2,417 findings, so the placement rule examines 2,417
occurrences it is sure about and each one sits in a container its tag allows. Closing every default slot in the same
way is how the slots that take more than their documented children were found, and left open: `<hr>` and headings in
`c2-menu`, `c2-list` and `c2-select`, plain buttons in `c2-overflow-list`.

Two things that run turned up in the components, for their owners:

- `c2-select` holds `<h3>` group headings and an `<hr>` in eight gallery cards, and its slot documentation lists only
  `c2-list-item`. Either the documentation or the cards are incomplete.
- `c2-split-button` had `@slotcomponent c2-menu-item` with no slot, though its rows go in the `menu` slot and the
  default slot is the label. The grammar now says `@accepts menu …`.

Where the implementation differs from the text below:

- **A missing container is reported on a whole page only.** The draft warns whenever no `c2-*` ancestor is visible.
  In a component's template that is the normal case (a file that renders only columns), so the rule stays silent there
  and speaks for an `.html` file with an `<html>` or `<body>`. The same holds for an `id` no element has.
- **Unknown content is wider than the draft lists.** Besides `${…}` and `{…}`, a capitalised framework component
  (which the scanner does not see as a tag), someone else's custom element, `<slot>`, `<template>`, a `v-for`/`*ngFor`
  and Angular's `@for` make a container's content unknown: no count, closed slot or placement fails on it.
- **A minimum is not checked on an empty container.** `<c2-tabs></c2-tabs>` may be filled by script; the rule needs at
  least one child written in the file.
- **These warnings do fail `c2n-mcp validate --strict`**, like every warning. An application that runs `--strict` in
  CI and has such markup would fail after upgrading; the open question about `--strict` below applies here too.
- **The generated skeleton carries no grammar tag.** The draft wanted new components to start with the grammar. A
  component with plain slots needs none, and a placeholder line would publish "any content" for every new component.
  The build asks for the tag at the moment it matters (a `@slotcomponent` without an `@accepts` fails), and the
  guidance says when to add the others.
- **Grammar warnings on the corpus do not fail the build.** `check:app-markup` fails on errors only, so a `child-count`
  or a reference warning on a gallery card would pass. The corpus has no warning of any kind today, so running that
  check with `--strict` would close the gap; it is left as a decision, since it also makes every other warning fatal.
- **The cross-check does not prove a written `@consumes` or `@provides` true.** Nothing verifies that
  `c2-form-field` really provides the field protocol; the one-sided check only notices if it stopped being declared.
- **A grammar tag is one line.** JSDoc hands a tag every paragraph up to the next tag, so prose after `@parent …` would
  be read as grammar: the parser takes the first line only.
- **A `@parent` line may name a slot for some containers and not others**, by writing two lines: `c2-menu-item` goes in
  a `c2-menu` directly, and in the `menu` slot of a `c2-split-button`.
- **`@parent` lists tags, so a long family is written out**: `c2-chart-series` names 25 charts. A new chart that is
  not added to the line shows up at once, as `misplaced-element` on its own gallery cards in `check:app-markup`.
- **The slot is required in `@accepts`.** With an optional slot, `@accepts c2-tab 1..*` and `@accepts default *` cannot
  be told apart without guessing. `default` is written out.
- **A line may end with ` - note`**, which `get_component` prints in brackets ("the panels, each matched to its tab by
  `id`"). The draft's examples had such notes in parentheses with no syntax for them.
- **`parents` is a list**, one entry per `@parent` line, so an element can belong to two containers under different
  conditions (`c2-list-item` under a `c2-list` at a depth, under a `c2-select` directly).
- **`@slotcomponent` stays** beside `@accepts` for now: `composition.slotted`, the "Children" line and the docs demo
  still read it. Deriving `composition` from the grammar is the step that lets it go.
- **No `requires legend=none` on the chart legend.** The legend's own documentation says a heatmap, a map and a bubble
  chart keep their `legend` position, because their built-in legend shows a key the linked one does not. The rule
  would be wrong for them, so the reference is declared without it. `requires` needs a way to say "unless", or the
  rule stays prose.
- **`c2-form-field`'s default slot is not `closed`.** Its documentation says "one form-associated `c2-*` element",
  which is wider than the 58 elements that use the field protocol's consumer. Closing the slot needs a check that every
  form-associated control is one of them (the detection cross-check of step 4).
- **`category:chart` includes the legend and the tooltip themselves**, since they sit in the Chart category. Harmless
  in `get_component`'s wording; the validator rule of step 2 needs a narrower match (a protocol the charts provide, or
  a list).
- **Protocols are detected within a package.** A consumer created in a superclass from another package is not seen;
  the registry follows the superclass chain inside the package only, as `composition` already does.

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
half is covered by [roles and ensembles](#roles-and-ensembles-wiring-between-siblings), further down. Whether a
correctly wired screen is also a good one is a third question, taken up in
[design rules](#design-rules-the-same-mechanisms-pointed-at-quality).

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

## Design rules: the same mechanisms, pointed at quality

The grammar and the ensembles say whether a screen is wired correctly. A screen can pass all of it and still be poor:
three "main" actions in one header, a card inside a card inside a card, a hard-coded grey that ignores the theme, a
filtered list with nothing to show when the filter matches no row. Nothing in c2n reports that today: `validate_markup`
checks the API, and the lab oracles and the gallery audit check function and accessibility.

The tools that check design for agents (Impeccable's detector, Taste Skill's finish gate, the `baseline-ui` and
`improve-ui` skills, the `lint` command of Google's `DESIGN.md`) show that a useful share of it is deterministic. They
also show where such rules go wrong: a rule that encodes a fashion ("no gradients", "never this font") fires on
projects that chose otherwise, and gets switched off. The ones that last check the code against something the project
or the library **declared**. `improve-ui` makes it a condition: a finding needs a binding contract, a link to what
runs, and one deterministic correction.

c2n has, or plans in this document, three such contracts. Each gives one family of design rules, and none needs a new
mechanism. A fourth family, on the rendered gallery, extends the audit that already exists.

| Contract                           | Design rules it can carry                                   | Needs                    |
| ---------------------------------- | ----------------------------------------------------------- | ------------------------ |
| The theme tokens (`@c2n/theme`)    | a literal where a token exists                              | nothing in this document |
| The grammar (`@accepts`, `@reads`) | nesting a component discourages, too many of a marked child | rollout steps 1 and 2    |
| The ensembles (roles, states)      | a state the pattern needs and the screen lacks              | rollout step 7           |

### 1. Token drift: a literal where a token exists

The app sets a colour, radius or shadow as a literal, in its own CSS or in a `--c2-*` variable, and the theme has a
token for that job. The screen then stops following the theme: it is wrong in dark mode, or after a rebrand.

```css
.summary {
  background: #f4f4f5; /* token-drift: --c2-theme--color-surface-container */
  border-radius: 6px; /* token-drift: --c2-theme--radius-md */
}
```

- The data is `@c2n/theme`'s `tokens.json`, which the registry already carries for `get_theme`.
- Matching a literal to a token is the hard part, and it exists: `themeExampleCss`
  (`packages/tools/mcp/scripts/gallery.ts`) rewrites the greys of gallery CSS to theme variables before the registry
  serves them. The rule reports where that function would rewrite. It leaves a strong colour and a block designed
  dark as written, and the rule inherits that caution.
- It covers the token groups that exist: colour, radius, shadow, border. The theme has no spacing or type scale, so
  there is no spacing rule to write, and that is a reason to consider those tokens, not to invent a scale in the
  validator.
- An app that brings its own tokens (`theming.md`, "bring your own tokens") maps them onto `--c2-theme--*` once. A
  literal in that mapping file is the point of the file, so the rule skips declarations of `--c2-theme--*` themselves.

This rule depends on nothing else here and can ship first.

### 2. Structure: what a component discourages

`@accepts` says what an element understands, and `closed` what it refuses. Design needs a third answer, between the
two: content that works and is usually a mistake. Two small additions to the tags above cover the cases found so far.

**A count on a read attribute.** `c2-page-header` reads `primary` on the children of its `actions` slot, and its
documentation says "the action marked `primary`", in the singular. Two of them is valid markup and an unclear screen.

```
@reads <attribute> on <child | descendant> [slot] [max=<n>]
```

```ts
/** @tag c2-page-header
 *  @reads primary on child actions max=1 */
```

**Discouraged content.**

```
@avoids <match> [on child | descendant] - <reason>
```

```ts
/** @tag c2-card
 *  @avoids c2-card on descendant - a card inside a card reads as nested boxes; use a divider or a list */
```

The reason is part of the tag: it becomes the finding's message and the line `get_component` prints under
Composition ("Avoid: a `c2-card` inside it. …"), so the agent reads the rule before it breaks it. A tag with no reason
fails the build.

Both examples are candidates, not decisions. Each `@avoids` and each `max` is the component owner's call, and the
proof rule applies in reverse: no gallery card and no example app may do what the tag discourages. If a good card
does, the tag is wrong.

### 3. States: what an ensemble needs besides its roles

An ensemble names the roles of a pattern and their wiring. The screens agents build with them fail in the moments the
happy path does not show: no rows, rows loading, the request failed, a filter that matches nothing. Impeccable gives
these two commands of their own (`harden`, `onboard`); here they belong to the ensemble, because which states exist
depends on the pattern.

```yaml
filtered-collection:
  # …purpose, roles, placement, wiring as above
  states:
    loading: collection shows its own loading state, or c2-skeleton rows of the same height
    empty: one sentence and one action (create the first record)
    no-results: says which filters are active and offers to clear them
    error: next to the collection, with a retry; the filters stay usable
```

A state names a component or a slot when one exists (`c2-skeleton`, a table's empty slot), and is checked against the
manifests like the wiring. The recipes get a generated "States" table beside their "Components" table.

States are mostly not for the validator. They live across files and in application code, and a tolerant scanner cannot
tell that an error is never shown. They are a checklist: for the agent that builds the screen (`get_ensemble` returns
them), and for a review.

### Design rules in the registry and the tools

```ts
export interface ElementGrammar {
  // …fields above
  reads?: { attribute: string; on: 'child' | 'descendant'; slot?: string; max?: number }[]
  avoids?: { match: Match[]; on: 'child' | 'descendant'; reason: string }[]
}

export interface Ensemble {
  // …fields above
  states?: Record<string, string>
}
```

**`validate_markup`.** Three rules, in a group of their own (`design`), all warnings and never errors: the markup
works.

| Rule                  | Fires when                                                                                      | Source         |
| --------------------- | ----------------------------------------------------------------------------------------------- | -------------- |
| `token-drift`         | a colour, radius, shadow or border literal in app CSS or a `--c2-*` value matches a theme token | `tokens.json`  |
| `marked-child-count`  | more children carry a `@reads` attribute than its `max`, in a slot whose content is in the file | `@reads … max` |
| `discouraged-content` | content matching an `@avoids` line, as a child or a descendant visible in the file              | `@avoids`      |

The existing `c2n-ignore` comment silences one line, with the reason beside it. Dynamic markup counts as unknown
content, as for the grammar rules. A finding always names the correction (the token, the reason), so the hook hands the
agent something it can act on.

**`get_component`.** The Composition section adds the `Avoid:` lines and the limit ("at most one `primary`").

**A review, as a skill.** With these three contracts a review of a built screen has something to stand on, which the
validator alone cannot give: it lists the `design` findings, then walks each ensemble the screen uses and reports the
roles and states that are missing. Two habits from the external skills are worth keeping: `improve-ui` caps a review
at three findings and drops any that no contract backs; Impeccable's `audit` ranks them by what they cost the user
(P0, the task cannot be completed, to P3, polish). The review writes findings and a plan and changes no file. It
belongs in `@c2n/skill` beside `c2n-components`, and it is not needed for the rules above to pay off.

### 4. The gallery: the cards agents copy

The three rules above read the application's source. A fourth family reads a rendered page, and c2n has one place
where that is already done and where it matters more than anywhere else: the gallery. `search_examples` and
`get_examples` hand gallery cards to agents as the look to start from, so a card with a stub line under its title or
text pressed against its edge is reproduced in every application that copies it. The gallery audit
(`apps/ui/scripts/gallery-shots.mjs --audit`) already renders every card in the light and the dark theme and reports
five kinds of finding: `color-contrast` (axe), `unregistered`, `empty`, `overflow` and `console`.

Impeccable's detector lists 63 checks. Most are about marketing pages (hero chips, marquees, gradient text) and do not
apply. These do, each as one more kind of finding in the same audit, measured on the rendered card:

| Kind             | Reports                                                                                 | Impeccable's rule                 | The fix, usually in the component                            |
| ---------------- | --------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------ |
| `stub-line`      | a title or heading on two or more lines whose last line holds one word                  | `unbalanced-heading`, `straggler` | `text-wrap: balance` on the title part, `pretty` on prose    |
| `small-text`     | painted text smaller than the theme's `font-size-sm` (12px)                             | `tiny-text`, `undersized-ui-text` | read the token; a smaller size is a decision someone defends |
| `cramped-text`   | text closer to the painted edge of its own box (border or background) than a few pixels | `cramped-padding`                 | padding from the component's variables                       |
| `long-line`      | running text of three lines or more with more than about 75 characters a line           | `line-length`                     | a `max-inline-size` in `ch` on the text part                 |
| `tight-leading`  | text on two or more lines whose line height is close to its font size                   | `tight-leading`                   | a line height on the part                                    |
| `grey-on-colour` | neutral grey text on a tinted or coloured surface, even where the contrast ratio passes | `gray-on-color`                   | a darker shade of the surface's hue, or the on-fill token    |

Three points on how to take them over:

- **The thresholds are ours.** Impeccable's pages give advice for reading text on a marketing page ("start around
  16px", a line height near 1.5), not cut-offs, and c2n is application UI at 14px. `small-text` checks against the
  theme token, which is a contract we already publish. The others get their numbers from a first run over the gallery:
  set each where the findings are the cards a person would also call wrong.
- **The ratchet stays a ratchet.** `apps/ui/gallery-audit.known.json` only shrinks. A new kind therefore lands with
  its findings fixed in the same change, or with each accepted finding entered with its reason, as the `console`
  entries for the image fallback are today.
- **A finding is a component bug more often than a card bug.** No component uses `text-wrap` today, so `stub-line`
  will mostly point at title parts (card, dialog, page header), and one fix there clears every card and
  every application.

Two more of its rules apply, but not through the gallery. `nested-cards` is the `@avoids` candidate above, checked over
the gallery as part of the grammar's corpus. `bounce-easing` (an easing that overshoots) is a source check on the
components, and belongs with the motion checks of the `modern-web-review` scan
(`.claude/skills/modern-web-review/scripts/scan.mjs`).

**Not here.** Running rendered checks on an application's own pages (these kinds, and the lab oracles in
`lab/scripts/lib/oracles.mjs`: overflow at a phone width, a focus ring that cannot be seen) is a separate proposal. So
are spacing and type-scale tokens, and reading or writing a `DESIGN.md`.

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

8. **Token drift.** Add `token-drift` as a warning in the `design` group. Run it over `apps/examples` and `lab/apps`
   first: every finding is a literal to replace or a case the matcher must learn to leave alone. It ships to apps once
   that run is quiet. It needs none of the steps above.
9. **Discouraged structure.** After step 2, add `max` on `@reads` and the `@avoids` tag, starting with the two
   candidates above, each agreed with the component's owner. The gallery and the example apps are the corpus, as in
   step 4: a card that trips a design rule means the card or the rule is wrong.
10. **States.** After step 7, add `states` to the two first ensembles and generate the recipes' "States" tables.
11. **Measure design.** In the lab round of step 5, count the `design` findings in the agent's output next to the
    wiring bugs, before and after each of steps 8 to 10. A rule that agents never trip, or that is mostly silenced with
    `c2n-ignore`, is removed. The review skill comes after this, if the findings show it has enough to say.
12. **Gallery kinds.** Add the audit kinds of "The gallery" one at a time, `stub-line` and `small-text` first: they
    have a clear fix and a contract behind them. Each lands with its findings fixed or accepted. This needs none of
    the steps above, and it improves what `search_examples` serves from the day it lands.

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
- **Do design warnings count under `--strict`?** `c2n-mcp validate --strict` fails on any warning, and an app may run
  it in CI. A new warning group would break those builds on upgrade. The proposal: the `design` group is reported but
  does not fail `--strict` until a flag opts in (`--strict=design`), and `get_changes` announces it.
- **How much may a design rule assume?** The three rules here check a declared contract. A rule with no contract
  behind it ("no more than one accent colour per view") is a taste, and belongs in the skill's guidance as advice, not
  in the validator. The line needs holding each time a rule is proposed.
- **Whose tokens?** `token-drift` checks against `@c2n/theme`. An app with a design system of its own declares it
  elsewhere, and a `DESIGN.md` (Google's format, with `colors`, `rounded` and `components` in its frontmatter) is
  becoming the common place. Reading one as a second token source would let the rule check the app's contract, not
  only ours. Left out until the rule has proved itself on the theme tokens.
- **Types for Code Mode.** If a typed SDK comes later, the grammar compiles into types (which children a container
  takes), so a type checker enforces what the validator enforces here. The registry shape above is chosen so that is a
  generator, not a redesign.
