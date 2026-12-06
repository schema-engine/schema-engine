---
'@schema-engine/forms-react': minor
---

- The shadcn registry's `FormSubmissionAlert` keeps a success alert until the next submission when `autoDismiss` is unset, as Forms Radiant does. Before, it hid after 5000 ms by default. Set `autoDismiss` (milliseconds) to hide it.
- The registry's `date` element derives its `date` rule through `derivedRules`, as the built-in elements do, instead of a transform on its schema's `rules`. `DateFieldSchema` is a plain object schema, so `generateFormConfigSchema({ io: 'output' })` no longer throws for an engine that registers it, and `DateFieldConfig` is its inferred type.

Run `shadcn add` again for the items you installed, `schema-engine-form-submission-alert` and `schema-engine-form-date` (or their `-radix` and `-aria` twins), to pick up both.
