---
'@schema-engine/forms': minor
---

`validateForm` refuses a duplicate element id (code `forms/duplicate-element-id`) and a duplicate rule id (code `forms/duplicate-rule-id`), each with `{ id }` as `params` and the issue at the second occurrence. Element ids are unique across the whole form (every step, inside groups and rows too), since an element's `id` is the base of its control's HTML id, which the document must hold once, in a row as anywhere else. A rule's optional `id` is unique among the rules of one element, so the `ruleId` of an issue names one rule. Step ids were already unique; a step and an element may share an id.

Breaking: a form config that gave two elements, or two rules of one element, the same `id` no longer validates. Rename one.

Before:

```ts
engine.validateForm({
	id: 'f',
	steps: [
		{
			id: 's',
			title: 'S',
			elements: [
				{ $type: 'input', id: 'a', name: 'x' },
				{ $type: 'input', id: 'a', name: 'y' },
			],
		},
	],
}); // passes, and the two inputs share one HTML id
```

After:

```ts
// throws a FormValidationError with the issue
// {
//   path: ['steps', 0, 'elements', 1, 'id'],
//   message: "Element id 'a' is a duplicate: element ids must be unique.",
//   code: 'forms/duplicate-element-id',
//   params: { id: 'a' },
// }
```
