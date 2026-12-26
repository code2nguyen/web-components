# @c2n/framework-types

Editor metadata for the [c2n web components](https://code2nguyen.github.io/web-components): completion and documentation for `c2-*` tags in plain HTML, Angular templates, Vue SFCs and Svelte, plus the Vue compiler options that make `v-model` work on the `c2-*` form controls. Everything is generated from the components' custom-elements manifests, the same source as the API tables on the docs site, so it cannot drift from the components.

```bash
npm install --save-dev @c2n/framework-types
```

React, Vue and Svelte need nothing from this package for types: `@c2n/components/react`, `@c2n/components/vue` and `@c2n/components/svelte` declare every tag (JSX `IntrinsicElements`, Volar `GlobalComponents`, `SvelteHTMLElements`).

## Files

| Export                                       | Content                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `@c2n/framework-types/html-custom-data.json` | VS Code / Volar [HTML custom data](https://github.com/microsoft/vscode-custom-data): every tag, attribute and value      |
| `@c2n/framework-types/web-types.json`        | [web-types](https://github.com/JetBrains/web-types) for WebStorm and the JetBrains IDEs                                  |
| `@c2n/framework-types/tsconfig.vue.json`     | `vueCompilerOptions` for a Vue app: `strictTemplates` with `data-*` accepted, and `v-model` bound to `value` / `checked` |

## VS Code

Point `html.customData` at the generated file, in `.vscode/settings.json`:

```json
{
  "html.customData": ["./node_modules/@c2n/framework-types/dist/html-custom-data.json"]
}
```

## WebStorm and the JetBrains IDEs

Nothing to configure: the package declares `web-types` in its `package.json`, which the IDE picks up from `node_modules`.

## Vue

Extend the fragment in the app's `tsconfig.json`:

```json
{
  "extends": ["./tsconfig.base.json", "@c2n/framework-types/tsconfig.vue.json"]
}
```

Declare no `vueCompilerOptions` of your own next to it: a local one replaces the inherited object rather than merging with it. The fragment turns on `strictTemplates`, which is what makes the generated template types do anything, `dataAttributes`, so it accepts `data-*` attributes, and `experimentalModelPropName`, so `v-model` on a `c2-*` control binds `value` (or `checked` on `c2-checkbox`, `c2-radio` and `c2-switch`) instead of the `modelValue` Volar assumes for a component.

A static attribute is a string in Vue, so a property that parses one takes it: `length="6"` for a number, `columns='[…]'` for JSON. A string that is not a number is still refused, and so is any string on a property that does not parse it. The property `v-model` binds keeps its own type: `c2-select` holds an array, so bind one (`:value="['fr']"`).

The [Frameworks guide](https://code2nguyen.github.io/web-components/guides/frameworks) covers each framework's setup.

## License

MIT
