# Password Field

`c2-password-field` is the password input of a sign-in form. It ships in the single `@c2n/components` package.

```bash
npm install @c2n/components
```

```js
import '@c2n/components/password-field'
```

```html
<c2-password-field name="password" placeholder="Password"></c2-password-field>
```

It has a show/hide toggle (`revealed`, `reveal-change`, `hide-toggle`) and a Caps Lock warning (`caps-lock-text`). It is
form-associated and validates `required`, `minlength` and `maxlength`.

## `c2-new-password-field`

The password field for choosing a password: sign-up, reset and change-password forms. It has its own import, so a sign-in
form does not load it.

```js
import '@c2n/components/password-field/new-password-field'
```

```html
<!-- Strength meter and a requirements checklist -->
<c2-new-password-field name="password" meter requirements="length;uppercase;number;symbol" minlength="10"></c2-new-password-field>

<!-- With the password generator -->
<c2-new-password-field name="password" generator meter></c2-new-password-field>
```

It has everything `c2-password-field` has, `autocomplete="new-password"` by default, and:

- a four-segment strength meter: `meter`, `strength-labels`, `scorer`, `strength`, `strength-change`;
- a requirements checklist, part of the field's validity: `requirements` (built-in `length`, `lowercase`, `uppercase`,
  `number`, `symbol`, or `{ label, pattern | test }` objects from script), `requirements-message`, `requirementStates`;
- a password generator: `generator` adds a button whose popover suggests a password or a passphrase (drawn with
  `crypto.getRandomValues`, loaded on first use), with `generator-options`, `generate()`, `showGenerator()`,
  `hideGenerator()` and the `generate-icon` and `generator-actions` slots.

`scorePassword(value)` is exported from its entry for use outside the element.

Styling of both goes through the `--c2-password-field*` custom properties listed in `custom-elements.json`.
