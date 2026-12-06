---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

- The header slot (`StepHeaderConfigSchema`) takes `showTitle`, default `true`, and the exported JSON Schema lists it. With `view.header.showTitle: false` the title stays in the page as the heading, visually hidden, so a screen reader still names the form or step by it; the description and the step counter are unchanged.
- When the hidden title is all a header shows (no description, no counter), the whole header is visually hidden and the shell leaves no empty band: the card's header section, the hero's header margin and the gap of a stack, sidebar or split screen drop out.
- Forms Radiant hides it with its `se-visually-hidden` class. The shadcn registry's `step-header` hides it with Tailwind's `sr-only`, and its `card-shell.css` and `hero-shell.css` collapse the header wrapper; copy `step-header` and the recipe styles again (`shadcn add`) to pick up `showTitle`.
