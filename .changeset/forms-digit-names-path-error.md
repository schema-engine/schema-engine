---
'@schema-engine/forms': minor
---

`validateForm` refuses a field name with an all-digit segment, such as `line.0` or `2024`: a path reads such a segment as a row index, so `setValue('line.0', …)` could never reach the field. The form state container now throws a `FormPathError` (exported from `@schema-engine/forms/state-container`) for a path it refuses, with the `path` and a `reason`, `'reserved-segment'` or `'missing-row'`, so a server that writes the keys of a posted body can catch a refused key and answer with a validation result. The message is unchanged, and the error is still an `Error`.

Breaking: rename a field whose name has an all-digit segment.

Before:

```ts
{ $type: 'input', name: 'line.0' } // accepted, and no write could reach it
try {
	container.setValue('__proto__', 1);
} catch (error) {
	// a plain Error: only the message says what was wrong
}
```

After:

```ts
{ $type: 'input', name: 'line_0' } // an all-digit segment is refused
try {
	container.setValue('__proto__', 1);
} catch (error) {
	if (error instanceof FormPathError) error.reason; // 'reserved-segment'
}
```

The values of a passed `submit()` keep `Object.prototype`, like `snapshot.values`: test a key with `Object.hasOwn(values, key)`, since `in` also finds `toString` and the other members of `Object.prototype`.
