# Flow Player

`c2-flow-player` ships in the single `@c2n/components` package.

```bash
npm install @c2n/components
```

```js
import '@c2n/components/flow-player'
```

```html
<c2-flow
  id="orders"
  nodes='[{"id":"web","label":"Web"},{"id":"api","label":"API"}]'
  edges='[{"source":"web","target":"api"}]'
  recording='[{"source":"web","target":"api","kind":"request","label":"GET","note":"The page loads."}]'
></c2-flow>
<c2-flow-player for="orders"></c2-flow-player>
```

The control bar of a `c2-flow` (or `c2-flow-editor`) with a `recording`: play, pause, step by step, a seek bar, the speed and a sentence about
the current step. It drives the flow's `play()`, `pause()`, `seek()` and `playbackRate`, and follows `playback-change`.

- `for`: the `id` of the flow. `label`: the accessible name.
- `renderStep({ step, position, total, source, target })` draws the text; the `actions` slot takes the app's own controls.
- Theme it with the `--c2-flow-player--*` variables and the parts.
