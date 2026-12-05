---
'@schema-engine/forms': minor
---

`engine.validateForm` and `safeValidateForm` check every config default against the value its field declares: each element's `defaultValue` (in a group or a list row too) and an array container's `initialValues`. A default the field refuses, such as a select `defaultValue` naming a disabled option or no option, is a form issue at that config key (`['steps', 0, 'elements', 2, 'defaultValue']`, or the list's `initialValues`), and so is a default whose value schema cannot check it synchronously. These defaults depend only on the config, and a field or an added list row that started from one failed the submission with `valueMismatch`.

Breaking: a config with such a default now fails validation instead of rendering. It already failed on every submit. Fix the default in the config.

Before:

```ts
engine.validateForm({
	id: 'signup',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [{ $type: 'select', name: 'plan', options: [{ value: 'a', label: 'A' }], defaultValue: 'c' }],
		},
	],
}); // returned the form, which started with 'c' and failed every submit with valueMismatch
```

After:

```ts
engine.validateForm(sameConfig); // throws FormValidationError: steps[0] (main).elements[0].defaultValue: The default does not match what this field declares: Invalid input
```

The runtime (`createFormRuntime`, `collectStartValues`) still checks the application's `defaultValues` when it starts: an entry its field refuses is dropped, the field starts from its config default, and the warning now reads "The defaultValues of these fields do not match what the form declares and are dropped" (an error "could not be checked and are dropped" for an entry a value schema cannot check). It then checks the merged start values once more: a `defaultValues` record merged into a record-valued `defaultValue` blended the two, and now a blend the field refuses starts from the `defaultValues` entry whole, with a warning "The start values of these fields do not match ...". The same `defaultValues` object checked again for the same config in the same page is not reported again, so a Forms Radiant form rendered in the browser warns once, not twice.
