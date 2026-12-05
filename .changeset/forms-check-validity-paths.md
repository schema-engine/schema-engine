---
'@schema-engine/forms': minor
---

`FormStateContainer.checkValidity` takes optional `paths`: the silent check of those fields and what is below them (`[]` is nothing and passes), as `validate(paths)` reads them. The runtime asks it for one field to know `field.valid` of a `field_commit`. A container of your own implements it by narrowing the check it already does; one that ignores `paths` answers for the whole form, so `field.valid` would be false for a commit whenever any other field is invalid.

Before:

```ts
class MyContainer implements FormStateContainer {
	checkValidity(): Promise<boolean> {
		return this.validateAll();
	}
}
```

After:

```ts
class MyContainer implements FormStateContainer {
	checkValidity(paths?: readonly string[]): Promise<boolean> {
		return paths ? this.validatePaths(paths) : this.validateAll(); // [] is nothing: it passes
	}
}
```
