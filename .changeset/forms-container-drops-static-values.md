---
'@schema-engine/forms': patch
---

`createFormStateContainer(...).submit()` no longer returns a value posted under the name of an element that holds no value, such as a submit button with a `name`, a container with no children, or a group or an array of only such elements. The container now drops what `engine.submissionSchema(config)` drops: both read one submission shape, and the engine records on each normalized element whether its registration declares a `value`, so a container built from a normalized config needs no element registry. A config the engine did not normalize carries no such record, and its elements are taken to hold a value, as before.

Before:

```ts
// elements: { $type: 'input', name: 'a' }, { $type: 'submit', name: 'send' }
container.setValue('a', 'x');
container.setValue('send', { evil: [1] });
await container.submit(); // { outcome: 'passed', values: { a: 'x', send: { evil: [1] } } }
```

After:

```ts
await container.submit(); // { outcome: 'passed', values: { a: 'x' } }
```
