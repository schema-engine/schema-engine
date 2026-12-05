---
'@schema-engine/forms': minor
---

The `required` rule counts whitespace-only text as empty, so `'   '` no longer passes a required field. There is no option to turn this off; an application that needs the old check can register its own `required` rule, since the last registration of a `$type` wins.

`minLength` and `maxLength` take an optional `trim` that counts the text without its leading and trailing whitespace. It is off by default, since spaces matter in a password. No rule changes the submitted value.

```ts
const bio = {
	$type: 'textarea',
	name: 'bio',
	rules: [{ $type: 'required' }, { $type: 'minLength', value: 10, trim: true }],
};
```
