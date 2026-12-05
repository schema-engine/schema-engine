---
'@schema-engine/forms': minor
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': patch
---

Name the built-in action buttons by their visible text. The submit, next and previous buttons of the `actions` slot set an `aria-label`, so a screen reader heard "Submit form" while the button showed "Submitting...", and an author's `aria-label` that did not contain the visible text broke voice control ("click Send" found nothing; WCAG 2.5.3, label in name). Forms Radiant and the shadcn registry's `form-actions` and `wizard-actions` blocks now set no `aria-label` on these buttons, so their accessible name is the label you see, the submitting label included.

Breaking: `WizardActionsConfigSchema` drops the `previousAriaLabel`, `nextAriaLabel` and `submitAriaLabel` labels, and `FormActionsConfigSchema` drops `submitAriaLabel`. The schemas are strict, so a form that still sets them fails validation. Put the text you want read in the visible label instead. The progress region's `regionAriaLabel` stays, since no visible text names that region.

Before:

```ts
view: {
	$type: 'card-wizard',
	actions: { labels: { next: 'Next', nextAriaLabel: 'Go to next step', submit: 'Send', submitAriaLabel: 'Send application' } },
}
```

After:

```ts
view: {
	$type: 'card-wizard',
	actions: { labels: { next: 'Next', submit: 'Send application' } },
}
```

A recipe block you wrote or copied (a registry block, or one from the docs examples) that reads `labels.submitAriaLabel`, `labels.nextAriaLabel` or `labels.previousAriaLabel` no longer type-checks: delete those `aria-label` attributes, or run `shadcn add` again for the recipes item you installed (such as `schema-engine-form-recipes`).
