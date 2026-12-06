---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

A recipe takes any number of steps, and the `wizard` recipe takes a `shell`. Behavior change: `validateForm` used to refuse a single-step recipe (`card`, `split-screen`, `hero-background`) on a form of several steps and a wizard recipe on a form of one step; both configs now validate. A form with no step is still `forms/no-steps`, with or without a `view`.

A recipe's kind now says how the steps are shown, not how many there are:

- A wizard recipe shows one step at a time, even a single one: the step header, progress at 1 of 1 and the submit button.
- A single-step recipe shows every step on one page inside its shell. Its header names the form (its `title` and `description`, no step counter) when more than one step is shown, and one press of the submit button validates and submits every step: the runtime submits from any step, every trigger runs the form's actions and those of every active step, and an invalid submission focuses the fields in error on every step without moving.

So a form builder can switch `view.$type` between `card` and `wizard`, and add or remove steps, without rewriting `view` or `steps`.

```ts
engine.validateForm({
	id: 'signup',
	view: { $type: 'card', shell: { appearance: { surface: 'flat' } } },
	steps: [contact, address], // shown together, submitted together
});
engine.validateForm({
	id: 'signup',
	view: { $type: 'wizard', shell: { appearance: { surface: 'flat' } } }, // keeps the card's shell
	steps: [contact], // progress at 1 of 1
});
```

The `wizard` recipe declares a `shell` slot that takes the card's `appearance` (`size` and `surface`). Its stack shell stays frameless until the `shell` picks a `surface`, which frames it with the card's border, shadow and background, in both renderers and the shadcn registry's `stack-shell`.

For renderer authors: `getRenderableSteps(config, currentStep, recipe)` takes the recipe the `view` selects (only the current step for a wizard recipe, every step otherwise), the new `stepHeaderContent` from `@schema-engine/forms/recipes/built-in` is what a step header shows, `FormRuntimeConfig` takes the form's `view`, and a Forms Radiant slot factory receives the recipe's `kind`. The shadcn registry's `step-header` and `stack-shell` changed; copy them again.

Breaking for renderer authors: `getRenderableSteps` needs its third argument, or it paints every step; pass `getViewRecipe(engine, config)`. A recipe bound to `wizardSpec` with `defineRecipe` or `defineFormRecipe` now covers its `shell` slot.
