# Recipe: an admin panel

A back-office application: a navigation of sections, lists of records, a page per record, settings. Follow the usual workflow (`SKILL.md`, or `get_workflow_guide` `workflow`); this recipe names the components to look up and how they fit together. Call `get_component` for each one before writing it. The lists inside follow `references/data-tables.md`, their API and file imports `references/connect-data.md`, the edit pages `references/forms.md`, an overview page `references/dashboard.md` (or `get_workflow_guide` with the topic `data-tables`, `connect-data`, `forms` or `dashboard`).

## Components

| Need                              | Component                                                                                                                                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The frame                         | `c2-app-shell`: banner, header, navigation, main, an aside and a footer, each in its own landmark, a skip link built in                                                                        |
| The header                        | `c2-header` in the shell's `header` slot, with a `c2-app-shell-toggle` for the navigation drawer                                                                                               |
| The navigation                    | a `c2-list` of `c2-list-item` links in the shell's `navigation` slot; `c2-side-nav` outside a shell                                                                                            |
| Search and commands               | `c2-command` in a `c2-modal` for a ⌘K palette, `c2-shortcut` for the keys, `c2-shortcut-sheet` to list them                                                                                    |
| The top of each page              | `c2-page-header`: breadcrumb, title with status badges, metadata, page actions that fold into a menu, tabs; `c2-condensing-page-header` keeps the title and main action in view on a long page |
| Sub-pages of a record             | `c2-tab-nav` when each tab is a route, `c2-tabs` for panels on one page                                                                                                                        |
| A record's fields                 | `c2-description-list` to read, `c2-form` to edit, `c2-inline-edit` for one field in place                                                                                                      |
| A list beside the record it opens | `c2-master-detail`, or a `c2-sheet` over the list                                                                                                                                              |
| History of a record               | `c2-timeline`, `c2-comment-thread`                                                                                                                                                             |
| Confirmations and outcomes        | `c2-confirm-dialog` before a destructive action, `c2-toast` (one `c2-toast-region` per app) after one, `c2-banner` for a notice                                                                |
| Empty, loading and error pages    | `c2-status-panel`, `c2-skeleton`, `c2-loading-overlay`, `c2-navigation-progress` between routes                                                                                                |
| Sign-in, passkeys and sessions    | the `login` and `account-security` blocks: `get_pattern` with the ID and the project's framework, connected to the app's own auth service                                                      |
| The user and their workspace      | `c2-avatar` and a `c2-menu` in the header's actions, `c2-theme-select` for light and dark                                                                                                      |

## Build it

1. Build the frame once: `c2-app-shell` with a `c2-header` in `header` and the navigation in `navigation`, the routed page in the default slot. The shell lays itself out from its own width (drawer, rail or side), so add no media queries for it.
2. Mark the current section in the navigation from the router, and start every page with a `c2-page-header`. Its breadcrumb and actions replace a hand-built title row.
3. A list page is a `c2-table` (`references/data-tables.md`) that opens a record on `row-activate`. A record page is a `c2-page-header`, then a `c2-description-list` of its fields, with an edit form (`references/forms.md`) in the page or in a `c2-sheet`.
4. Ask before a destructive action with `c2-confirm-dialog`, and report each outcome with a `c2-toast` from the one `c2-toast-region`.
5. Give each empty list, failed request and missing record a `c2-status-panel` with its next step, not a blank page.
6. Theme the whole application once (`references/theming.md`, `get_workflow_guide` `theming`), so every page follows the same tokens and dark mode.
7. When the app reports usage to its analytics, call `trackComponents({ events, track })` from `@c2n/core/track-components.js` once in the frame instead of adding listeners. It passes the event, the tag and the nearest `data-track`, never the content, and returns a function that stops it.

## Layout

- Keep the navigation short and stable: the sections a user works in, grouped under a few headings, the same on every page. Settings and the account go to the header's menu, not between the work sections.
- Every page has the same skeleton, so the user finds things by position: `c2-page-header` (where am I, what is this, what can I do), then the content. The main action is always the header's `primary` one.
- A list page gives its width to the table. A record page puts the record's fields in the main column and what accompanies it (metadata, history, related records) in the shell's `aside` slot or a narrower column.
- A settings or edit page is a capped-width column of sections, not a full-width form.
- Open a record the same way everywhere: a page for something the user works on for a while, a `c2-sheet` or `c2-master-detail` for a quick look or edit that keeps the list in view. Do not mix both for the same kind of record.
- Outcomes appear in one place: a `c2-toast` for what just happened, a `c2-banner` at the top of the page for a condition that lasts (read-only mode, a failed sync).

For the decisions that are the same on every screen (emphasis, space, colour, states, wording), see `references/design.md` (`get_workflow_guide` `design`).

## Start from

`search_examples` with "app shell", "admin" or "settings", and `get_examples` with `view: "index"` for `c2-app-shell` and `c2-page-header`: their gallery cards are complete frames. The example apps show the pages inside a frame, not the frame: the Orders Admin app (Angular), at `https://code2nguyen.github.io/web-components/examples/orders-admin-angular`, for a list with bulk actions, and the Support Inbox (Vue), at `https://code2nguyen.github.io/web-components/examples/support-inbox-vue`, for a list of conversations beside the one it opens.
