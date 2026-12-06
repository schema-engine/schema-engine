---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

- The header slot (`StepHeaderConfigSchema`) takes `showTitle`, default `true`, and the exported JSON Schema lists it. With `view.header.showTitle: false` the title stays in the page as the heading, visually hidden, so a screen reader still names the form or step by it; the description and the step counter are unchanged.
- Forms Radiant's step header hides the title with its `se-visually-hidden` class. The shadcn registry's `step-header` hides it with Tailwind's `sr-only`; copy it again (`shadcn add`) to pick up `showTitle`.
