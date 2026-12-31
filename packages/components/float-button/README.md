# Float Button

`c2-float-button` and `c2-speed-dial` ship in the single `@c2n/components` package.

```bash
npm install @c2n/components
```

`c2-float-button` is a round button in a corner of the screen for its main action. It fires the native `click`.

```js
import '@c2n/components/float-button'
```

```html
<c2-float-button label="Compose"></c2-float-button>
```

## Speed dial

`c2-speed-dial` is a float button that opens a few related actions. It has its own import, which also registers `c2-float-button-action`, and takes the same `--c2-float-button__*` variables. Listen for `action-select`: its `detail.value` is the `value` of the action.

```js
import '@c2n/components/float-button/speed-dial'
```

```html
<c2-speed-dial label="Create" direction="up">
  <c2-float-button-action label="Upload file" value="upload">⬆</c2-float-button-action>
  <c2-float-button-action label="New note" value="note">✎</c2-float-button-action>
</c2-speed-dial>
```

See `custom-elements.json` for the full API.
