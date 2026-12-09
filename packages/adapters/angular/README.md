# @c2n/angular

Angular bindings for the [c2n web components](https://code2nguyen.github.io/web-components): `ControlValueAccessor` directives, so `ngModel`, `formControl` and `formControlName` work on the `c2-*` form controls.

Angular's built-in value accessors match `input`, `select` and `textarea` only. On a form-associated custom element, `ngModel` finds no accessor: Angular throws `NG01203: No value accessor for form control` in development and fails on `writeValue` in a production build. `ngDefaultControl` borrows the `<input>` accessor, which never reads a toggle's `checked` and resets an array value to `''`. This package supplies the missing half.

```bash
npm install @c2n/components @c2n/angular
```

Requires `@angular/core` and `@angular/forms` 20 or later.

## Usage

Import the accessors next to `FormsModule` (or `ReactiveFormsModule`), and keep `CUSTOM_ELEMENTS_SCHEMA` for the `c2-*` tags:

```ts
import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core'
import { FormsModule } from '@angular/forms'
import { C2_FORM_ACCESSORS } from '@c2n/angular'
import '@c2n/components/text-field'
import '@c2n/components/switch'

@Component({
  selector: 'app-filters',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [FormsModule, ...C2_FORM_ACCESSORS],
  template: `
    <c2-text-field [(ngModel)]="query" name="query" placeholder="Search" aria-label="Search"></c2-text-field>
    <c2-switch [(ngModel)]="openOnly" name="openOnly">Open only</c2-switch>
  `,
})
export class FiltersComponent {
  query = ''
  openOnly = false
}
```

| Export              | Binds                                                                                                                                   |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `C2ValueAccessor`   | `value` of every `c2-*` control that has one (`c2-text-field`, `c2-select`, `c2-date-input`, …): read on `input`, touched on `focusout` |
| `C2CheckedAccessor` | `checked` of `c2-checkbox`, `c2-radio` and `c2-switch`: read on `change`, touched on `focusout`                                         |
| `C2_FORM_ACCESSORS` | Both, to spread into `imports`                                                                                                          |

The directives select by tag and `ngModel` / `formControl` / `formControlName`, so nothing else in a template changes. A `c2-select` carries its selection as a `string[]`, and that is what the bound model receives. `setDisabledState` sets the element's `disabled`.

The accessors are generated from the components' custom-elements manifests, so every form control in a release has one. The [Frameworks guide](https://code2nguyen.github.io/web-components/guides/frameworks) covers the rest of Angular's rules for custom elements (property bindings, kebab-case events, typing `$event`).

## License

MIT
