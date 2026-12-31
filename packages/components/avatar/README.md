# @c2n/avatar

Avatar components built with Lit: `c2-avatar` renders an image, initials or slotted content, `c2-avatar-group` creates a responsive overlapping stack with an automatic overflow count, and `c2-editable-avatar` lets people change the photo.

```bash
npm install @c2n/components
```

```html
<script type="module">
  import '@c2n/components/avatar'
</script>

<c2-avatar name="Ada Lovelace" initial-count="2"></c2-avatar>
<c2-avatar name="Ada Lovelace" src="/ada.jpg" status="online"></c2-avatar>
<c2-avatar name="Ada Lovelace" auto-color initial-count="2"></c2-avatar>

<c2-avatar-group aria-label="Contributors" style="--c2-avatar-group--max-width: 160px">
  <c2-avatar auto-color name="Ada Lovelace"></c2-avatar>
  <c2-avatar auto-color name="Grace Hopper"></c2-avatar>
  <c2-avatar auto-color name="Alan Turing"></c2-avatar>
  <c2-avatar auto-color name="Katherine Johnson"></c2-avatar>
</c2-avatar-group>
```

- **Content resolution**: the `src` image first (a failed load fires `error` and falls back to the initials), then slotted content (an icon, an emoji, an `<img>`), then the initials computed from `name`. `initial-count="2"` uses the first and last word of a longer name; `initials` overrides the computation.
- **Colour**: `auto-color` derives a stable hue from the name, tunable with the `auto-color--saturation` and `--lightness` tokens.
- **Status and badge**: `status="online|away|busy|offline"` draws a dot in the bottom-right corner; the `badge` slot replaces it with your own element (a count, an icon) and gets the same ring.
- **Sizing**: one `--c2-avatar--size` token drives width, height and the font size (40% of the size by default); `--c2-avatar--width` and `--height` override it for non-square shapes.
- **Accessibility**: the avatar is `role="img"` labelled by `alt` or `name`.

Every visual aspect is a CSS custom property (`--c2-avatar--*`, `--c2-avatar-group--*`, `--c2-avatar__badge--*`, `--c2-avatar__image--*`). The full list is in `custom-elements.json` and on the docs site.

## Editable avatar

`c2-editable-avatar` is a `c2-avatar` whose photo people choose, replace or remove. It has its own import and the same variables.

```html
<script type="module">
  import '@c2n/components/avatar/editable-avatar'
</script>

<c2-editable-avatar name="Ada Lovelace" src="/ada.jpg" accept="image/png, image/jpeg" max-size="2000000"></c2-editable-avatar>
```

It shows the chosen image at once. Listen for `avatar-change` to upload its `detail.file`, for `avatar-remove` to delete the saved image, and for `file-reject` when a file does not match `accept` or `max-size`. `browse()` and `removeImage()` do the same from your own buttons.
