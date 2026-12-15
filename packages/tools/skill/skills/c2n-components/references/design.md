# Design defaults for a c2n screen

Valid markup is not yet a good screen. This guide holds the design decisions an application makes around the components: structure, emphasis, space, text, colour, states. Each is written as what to do with c2n, because the components already settle much of it.

**These are defaults, not rules.** The project's own design system wins: a `DESIGN.md`, a style guide, tokens and variants that already exist, or the way the existing screens are built. Read those first (workflow §1) and follow them where they differ. `validate_markup` does not check anything here.

## Structure

- Start from the frame the library has: `c2-app-shell` for the application, `c2-page-header` at the top of every page. Do not hand-build a title row, a sidebar or a breakpoint for them: the shell and the header lay themselves out from their own width.
- Group with one level of surface. A `c2-card`, a `c2-dash-card` or a `c2-fieldset` is a box; a box inside a box inside a box is noise. Inside a surface, separate with space, a heading or a `c2-separator`.
- Put what the user came for first: top and leading edge. Supporting detail goes below it or in the shell's aside, not beside it at the same weight.
- Let content set the width of text and forms, not the window: wrap them in a container of your own with a `max-inline-size` (about 65 to 75 characters for running text). Tables, dashboards and editors take the full width.

## Emphasis

- One main action per view. In a `c2-page-header`, mark it `primary` in the `actions` slot and give the others an `overflow-priority`; the header folds them into a menu when space runs out.
- `c2-button` has one themed look, and no `variant` attribute. A quieter or a destructive look is a gallery card (`get_examples` with `view: "index"` for `c2-button`), named once as a variant (`references/variant-components.md`) and reused. Do not restyle buttons one at a time.
- A destructive action sits apart from the main one, and asks first: `c2-confirm-dialog`, or `c2-popconfirm` beside the button for a small one.
- Emphasis is relative. If everything on the screen is bold, coloured or boxed, nothing is: remove emphasis from the secondary things before adding it to the main one.

## Space

- The theme has no spacing tokens: sizes, paddings and gaps are outside it (`references/theming.md`). Define a short scale once in the app's CSS (`--app-space-1` to `-6` on a 4px base is enough) and take every gap in your own layout from it. Reuse an existing scale when the project has one.
- More space between groups than inside them. Related controls sit close; a new group starts with a visibly larger gap. This does more for a screen than borders do.
- Change a component's inner padding or size through its `--c2-<component>__<part>--<property>` variables, on a class, when a whole screen needs to be denser or roomier. Never with `padding` or a size on the host.
- Lay out with CSS grid and flex in your own wrappers, with `gap`. Use the layout a component brings before writing one: `--c2-form--columns` for a form, `c2-dashboard` for panels, `c2-master-detail` or `c2-split-panel` for two panes.

## Text

- Components inherit the page font (`--c2-theme--font-family` is unset by default) and use two sizes, `--c2-theme--font-size-md` (14px) for body and controls and `--c2-theme--font-size-sm` (12px) for supporting text. Keep your own text on those two, plus a small set of heading sizes defined once. Nothing below the small size.
- Headings you write yourself get `text-wrap: balance`; paragraphs get `text-wrap: pretty`.
- Figures in columns and KPIs need digits of equal width. `c2-format-number` and the table's numeric cells already use `tabular-nums`: format numbers through them, and align numeric columns to the end (`align` on `c2-table-column`).
- Text that can be long (a name, a translated label, a user's input) will be. Let it wrap, or clamp it with `c2-truncate`; never give it a fixed width that fits only the sample data.

## Colour

- Every colour comes from a `--c2-theme--*` token or a variable that follows one (`get_theme` before any CSS). A literal hex value is wrong in dark mode or after a rebrand; `validate_markup` reports the ones that equal a token (`token-drift`).
- The primary colour marks the main action and the current selection. Used for decoration as well, it stops meaning either.
- `color-error`, `color-success` and `color-warning` are for status only, and never the only signal: pair the colour with text or an icon (`c2-badge`, `c2-status-light`).
- Secondary text uses `color-on-surface-variant`; on a container surface use `color-on-surface-variant-strong`, which is the one that keeps its contrast there. Do not grey text out with opacity.
- Chart series take `--c2-theme--chart-series-1` to `-8`, in order.

## States

A screen has more than its filled-in state. Before calling one done, each part that loads data has all of these:

| State          | Use                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| Loading        | the component's own `loading` where it has one (`c2-table`), else `c2-skeleton` in the shape of what arrives |
| Empty          | `c2-status-panel`: one sentence saying what belongs here, and one action that creates the first item         |
| No results     | different from empty: say that the filters match nothing, and offer to clear them                            |
| Error          | `c2-status-panel` or `c2-banner` where the content would be, with a retry; the rest of the page stays usable |
| Field error    | under its own field, through `c2-form-field` and `c2-form`, not in a list far from the control               |
| Busy on submit | the button's `running`; `c2-form` keeps the form busy through `detail.waitUntil(promise)` on `valid-submit`  |
| Done           | a `c2-toast` for an outcome that needs no decision; say what happened, not only "Success"                    |

## Motion

Add none. The components animate what needs it and respect reduced motion; `--c2-theme--motion-scale` speeds it up, slows it down or turns it off for the whole app. Motion of your own is for a change the user would otherwise miss, never for arrival of content on scroll.

## Words

- A button says what it does, as a verb and its object: "Create invoice", not "Submit" or "OK". The confirm button of a dialog repeats the action ("Delete project"), so the dialog reads without its body.
- An error says what happened and what to do next, in the user's terms. No code or stack as the message.
- Every control has a visible label (`c2-form-field`); a placeholder is an example, not a label. An icon-only button has an `aria-label`.
- One name per thing across the app: a "project" does not become a "workspace" on the next page.
- Text inside the components (a table's "No rows", a dialog's "Close") is theirs, in English until the app translates or rewords it (`addTranslations`); the **Text and languages** table on each component's API page lists the messages.

## Before finishing

Check the screen at a phone width and in dark mode, with the longest realistic content and with none. Then read it as someone who did not build it: is the main action obvious, does each group read as a group, does every state above exist?
