# @c2n/sass

The Sass library the [c2n web components](https://code2nguyen.github.io/web-components) are styled with: the CSS-variable theming engine and a few shared mixins. Use it to author a component of your own in the same style as the `c2-*` ones, with the same `--c2-<component>__<part>--<property>` variable names.

Applications that only use the components do not need it: their styles are compiled into `@c2n/components`.

```bash
npm install --save-dev @c2n/sass sass
```

Vite and other bundlers resolve `@c2n/sass/<module>` from `node_modules`. The Sass command line and JavaScript API need either the Node package importer, with `pkg:` in the `@use` (`@use 'pkg:@c2n/sass/css-variable'`), or `node_modules` on the load path:

```bash
sass --pkg-importer=node src/note.scss   # with @use 'pkg:@c2n/sass/…'
sass --load-path=node_modules src/note.scss
```

```js
import * as sass from 'sass'

sass.compile('src/note.scss', { importers: [new sass.NodePackageImporter()] }) // with @use 'pkg:@c2n/sass/…'
sass.compile('src/note.scss', { loadPaths: ['node_modules'] })
```

## Theming engine

`css-variable` turns a map of defaults into documented CSS custom properties:

```scss
@use '@c2n/sass/css-variable' as css with (
  $prefix: my-note,
  $theme: (
    container--gap: 8px,
    container--background-color: #ffffff,
  )
);

.container {
  gap: css.cssVar(container--gap); // var(--my-note__container--gap, 8px)
  background-color: css.cssVar(container--background-color);
}
```

A name reads `--<prefix>__<part>[__<state>]--<css-property>`: `__` separates the prefix, the part and an optional state (`container__selected--background-color`), `--` the CSS property. A key without `--` names a variable of the whole component, with no part: `cssVar(gap)` reads `var(--my-note--gap, …)`. The default comes from the `$theme` map, so the rule bodies hold no literals.

## Modules

| Module                      | Content                                                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@c2n/sass/css-variable`    | `cssVar()`: the theming engine above                                                                                                                                      |
| `@c2n/sass/focus`           | `forced-colors-ring`: a focus outline that survives forced colors (Windows High Contrast)                                                                                 |
| `@c2n/sass/pointer`         | `hover`: hover styles only where a pointer can hover, so a touch does not leave a sticky hover state                                                                      |
| `@c2n/sass/preferred-width` | `preferred-width($width)`: the width a size container asks for where a page gives it the width of its content                                                             |
| `@c2n/sass/scrollbar`       | `themed`: a themed scrollbar                                                                                                                                              |
| `@c2n/sass/text-size`       | `fixed`: code wider than the screen keeps its font size on an iPhone; `field($size)`: a field writes at least 16px on a touch screen, so an iPhone does not zoom the page |
| `@c2n/sass/visually-hidden` | `visually-hidden`: hidden on screen, still read by screen readers                                                                                                         |
| `@c2n/sass/animation`       | Easing curves and durations                                                                                                                                               |
| `@c2n/sass/variables`       | State-layer opacities and shared colour values                                                                                                                            |

```scss
@use '@c2n/sass/focus';
@use '@c2n/sass/pointer';

.row {
  @include pointer.hover {
    background: var(--my-note__row__hover--background-color, #f4f4f5);
  }
}
.field:focus-within {
  @include focus.forced-colors-ring;
}
```

## License

MIT
