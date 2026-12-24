# @c2n/core

The shared runtime of the [c2n web components](https://code2nguyen.github.io/web-components): localization, the live-region announcer, the session timeout model, typed event maps, and the Lit helpers and controllers the components are built from.

`@c2n/components` depends on it. An application imports from it for the few things that belong to the app rather than to one component, such as its languages: declare it next to `@c2n/components`, at the same version, because a strict package manager (pnpm, Yarn Plug'n'Play) resolves only the packages an app declares.

```bash
npm install @c2n/components @c2n/core
```

Every module is its own subpath (`@c2n/core/<module>.js`); there is no index.

## For applications

**Languages.** Components ship English text; add your languages once, before or after the components load:

```ts
import { addTranslations } from '@c2n/core/localize.js'

addTranslations({
  fr: {
    modal: { close: 'Fermer' },
    'todo-list': { noTasksYet: 'Aucune tâche pour le moment', done: '{0} sur {1} terminées' },
  },
})
```

The language is the nearest `lang` attribute, else the browser's. Each component's API page lists its messages. See the [Languages guide](https://code2nguyen.github.io/web-components/guides/languages).

**Screen reader announcements.** One shared, visually hidden live region for the page:

```ts
import { announce } from '@c2n/core/live-region.js'

announce('3 results')
announce('Upload failed', { politeness: 'assertive' })
```

`new LiveAnnouncer({ root })` puts a region of its own inside another root, such as an open `<dialog>`.

**Usage events.** Reports which components people use to your own analytics, with none of their content. See the [Usage events guide](https://code2nguyen.github.io/web-components/guides/usage-events).

```ts
import { trackComponents } from '@c2n/core/track-components.js'

const stop = trackComponents({
  events: ['valid-submit', 'sort-change', 'click'],
  track: ({ event, component, name }) => analytics.track(event, { component, name }),
})
```

**Typed events.** `EventMapOf<T>` from `@c2n/core/event-helper.js` gives the event map of a component class, for a handler typed outside the element: `EventMapOf<Table>['selection-change']`.

| Module                               | What it is for                                                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `localize.js`                        | `addTranslations`, `addMessages`, `formatMessage`: the components' messages in your languages      |
| `live-region.js`                     | `announce`, `clearAnnouncements`, `LiveAnnouncer`                                                  |
| `session-timeout.js`                 | `SessionTimeout`: an idle-session model shared by an app's tabs, for a timeout warning             |
| `controllers/session-timeout.js`     | The same model as a Lit reactive controller                                                        |
| `track-components.js`                | `trackComponents`: reports component events to your own analytics, without their content           |
| `csv.js`                             | `parseCsv`, `readCsv`, `detectDelimiter`, `detectHeaderDelimiter`: delimited text as rows of cells |
| `event-helper.js`                    | `EventMapOf`, `TypedAddEventListener`, `TypedRemoveEventListener`                                  |
| `dom-helper.js`                      | `redispatchEvent` and DOM utilities, for components built on top of the c2 ones                    |
| `element-helper.js`, `lit-helper.js` | The `customElement` and `property` decorators the components use, and Lit utilities                |
| `controllers/*.js`, `contexts/*.js`  | Reactive controllers (drop zone, virtual scroll, breakpoints, …) and the contexts components share |

The other modules serve the components themselves and may change between releases.

## License

MIT
