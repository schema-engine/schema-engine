---
'@schema-engine/registry': minor
---

Errors thrown while a registry is built or bound are `RegistryError`s with a stable `code`, where 0.5 threw plain `Error`s. A `RegistryError` is still an `Error`, so `instanceof Error` keeps working. It carries `code` (`RegistryErrorCode`), `kind` (absent when the lookup is not a registry, as a function is), `$type` and, where the code needs them, `key`, `childPath` and `outerChildPath`. Branch on `code`, not on the message.

| Code                                                                     | Thrown when                                                       |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| `'invalid-schema'`                                                       | a registration's `schema` is not a Standard Schema                |
| `'invalid-child-paths'`, `'duplicate-child-path'`, `'nested-child-path'` | a registration's `childPaths` breaks a rule                       |
| `'duplicate-type'`                                                       | a `$type` repeats while `duplicates` is `'error'`                 |
| `'unknown-binding'`, `'missing-binding'`, `'binding-overrides-contract'` | `bindRegistry` gets bindings that do not match its contracts      |
| `'invalid-declaration'`                                                  | a domain package refuses a declaration other than the child paths |

The messages of the 0.5 errors are unchanged, except those about the shape of `childPaths`, which describe the object form of a child path. `assertStandardSchema` on its own still throws a plain `Error`. The parse and export codes (`'schema-changes-type'`, `'schema-breaks-child-path'`, `'unreachable-child-path'`, `'unknown-accepted-type'`, `'definition-name-clash'`) are new with the APIs that throw them.

`isStandardSchema(schema)` is exported, the check `createRegistry` runs on a registration's schema, so a domain package can test a schema of its own and throw a `RegistryError`.

```ts
// before
try {
	createRegistry('Widget', widgets, { duplicates: 'error' });
} catch (error) {
	if (error instanceof Error && error.message.includes('is registered twice')) report(error);
}
// after
try {
	createRegistry('Widget', widgets, { duplicates: 'error' });
} catch (error) {
	if (error instanceof RegistryError && error.code === 'duplicate-type') report(error);
}
```
