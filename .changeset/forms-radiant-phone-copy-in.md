---
'@schema-engine/forms-radiant': minor
---

The phone input is copy-in source, and `libphonenumber-js` and `country-flag-icons` are no longer dependencies. Install `libphonenumber-js`, copy the files from the [Phone input](/docs/forms-radiant/phone-input) page and register `PhoneInputElementRegistration` beside `schemaFormRegistrations`. The copy shows the country's ISO code instead of a flag, so there is no flag request and no `unsafeHtml`. `schemaFormRegistrations` holds 17 elements; `PhoneInputElementRegistration` is removed from `/registrations` and `createRadiantPhoneValidationRegistration` from the root. A `phone-input` element with no registration fails as an element the engine does not register.

```diff
  import { createRadiantFormEngine, schemaFormRegistrations } from '@schema-engine/forms-radiant';
+ import { PhoneInputElementRegistration } from './form-elements/radiant-phone-input';
- const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
+ const engine = createRadiantFormEngine({ elements: [...schemaFormRegistrations, PhoneInputElementRegistration] });
```

Validation changes with it. Without the copy, a `phone` rule on any element checks E.164 syntax only, so `+9991234567` now passes where 0.5 with `schemaFormRegistrations` rejected it. A custom `phone-input` binding no longer gets an implicit `phone` rule. To keep the full number check without the widget, on a client or a headless server, register the copy's validation alone:

```ts
import { createPhoneValidationRegistration } from './form-elements/radiant-phone-number';
const engine = createFormEngine({ elements, validations: [createPhoneValidationRegistration()] });
```

For a phone field with no library, use `{ $type: 'input', type: 'tel', rules: [{ $type: 'phone' }] }`.
