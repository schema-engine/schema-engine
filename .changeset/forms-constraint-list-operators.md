---
'@schema-engine/forms': minor
---

Constraint operators each have one meaning, and lists have their own operators: `in` and `not_in` (one value is one of a list, SQL `IN`), `contains_any` (a list holds at least one of a list, Postgres `&&`) and `contains_all` (a list holds every item of a list, Postgres `@>`). `contains` asks whether text holds a substring or a list holds an item, and `equals` compares like with like, two lists being equal when they hold the same items in any order. Items compare strictly, with no coercion, and every `not_` operator is the exact opposite of its positive operator.

Before:

```ts
{ field: 'inquiryType', operator: 'contains', value: ['sales', 'partnership'], $type: 'show' }
{ field: 'role', operator: 'not_contains', value: ['admin'], $type: 'hide' }
{ field: 'interests', operator: 'equals', value: 'sports', $type: 'show' } // a checkbox group holding ['sports']
```

After:

```ts
{ field: 'inquiryType', operator: 'in', value: ['sales', 'partnership'], $type: 'show' }
{ field: 'role', operator: 'not_in', value: ['admin'], $type: 'hide' }
{ field: 'interests', operator: 'contains', value: 'sports', $type: 'show' } // holds whatever else is chosen
```

`equals` no longer reads a one-item list as its item, so `equals: 'sports'` held for `['sports']` and not for `['sports', 'music']`; `contains: 'sports'` holds for both. `validateForm` refuses a config that would change meaning in silence: `contains` or `not_contains` with a list (the issue names `in` or `not_in`), and, on a field whose registration says it holds a list (a checkbox group, a multiple select, an array of rows), `equals` with one value (the issue names `contains`), `in`, `not_in` and the comparisons. It also refuses `contains_any`, `contains_all` and `equals` with a list on a one-value field, and a list operator with one value. The constraint schema and its JSON Schema say which kind of `value` each operator takes, and an element whose own schema accepts any `constraints` is held to it too.

Three edge results changed: `not_contains` holds for an absent source value (`undefined`, `null`) or one that is neither text nor a list, as the opposite of `contains`; `contains` no longer reads a number as text, so `contains: '2'` does not hold for `123`; and `greater_than` and `less_than` hold only for a number or text that reads as one, so an empty field is no longer read as `0`.
