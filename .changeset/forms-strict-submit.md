---
'@schema-engine/forms': minor
---

Add a strict submission to the form state container, for a server that must refuse what a browser posted rather than drop it. `submit({ strict: true })` answers `{ outcome: 'invalid', refused }` with one `{ path, reason }` (`FormValueRefusal`) for each key a passed submission would leave out or replace, nested paths included: a key no field that holds a value declares (`'undeclared'`, a static element's name too), a value at a path that takes no part (`'excluded'`: a hidden or disabled field, a row field a constraint hides, a field of a skipped step) and a top-level key the config's `payload` replaces (`'payload'`). `submit({ values })` submits a whole tree, written as `setValues` writes it in the same update, so its keys with a reserved segment are refused too (`'reserved-segment'`), inside the value of a field that holds a record as well (`copy.constructor` for `{ copy: { en: 'x', constructor: 'y' } }`). A plain `submit()` is unchanged.

Breaking for a container of your own that implements `FormStateContainer`: `submit` takes the `FormSubmitOptions`, and an `'invalid'` result may carry `refused`. The conformance suite checks both.

Before:

```ts
// payload: { tenant: 'from-payload' }
const body = { a: 'x', zzz: 'undeclared', tenant: 'spoofed' };
container.setValues(body);
await container.submit(); // { outcome: 'passed', values: { a: 'x', tenant: 'from-payload' } }
```

After:

```ts
await container.submit({ strict: true, values: body });
// { outcome: 'invalid', refused: [{ path: 'zzz', reason: 'undeclared' }, { path: 'tenant', reason: 'payload' }] }
```
