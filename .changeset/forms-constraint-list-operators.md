---
'@schema-engine/forms': minor
---

Constraint operators each have one meaning, and lists have their own operators: `in` and `not_in` (one value is one of a list, SQL `IN`), `contains_any` (a list holds at least one of a list, Postgres `&&`) and `contains_all` (a list holds every item of a list, Postgres `@>`). `contains` asks whether text holds a substring or a list holds an item, and `equals` compares like with like, two lists being equal when they hold the same items in any order. Items compare strictly, with no coercion, and every `not_` operator is the exact opposite of its positive operator.

Breaking: rewrite the constraints whose meaning changed. Before:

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

No operator reads a one-item list as its item any more, so `equals: 'sports'` held for `['sports']` and not for `['sports', 'music']`; `contains: 'sports'` holds for both. `validateForm` refuses the configs whose meaning changed: `contains` or `not_contains` with a list (the issue names `in` or `not_in`), and, on a field whose registration says it holds a list (a checkbox group, a multiple select, an array of rows), `equals` or `not_equals` with one value (the issue names `contains` or `not_contains`), `in`, `not_in` and the comparisons. It also refuses `contains_any`, `contains_all`, and `equals` or `not_equals` with a list, on a one-value field; `contains` on a number or boolean field; `greater_than` and `less_than` on a boolean field; on an array of record rows, every operator but `is_empty`, `is_not_empty` and `equals: []`, since a record is never an item; and a `value` no source could match (a list operator with one value, an object, `greater_than: 'abc'`). The constraint schema and its JSON Schema say which kind of `value` each operator takes, and an element whose own schema accepts any `constraints` is held to it too.

`validateForm` also refuses a `value` its source field could never hold, checked against the field's own value schema (the registration's `value`, as the submission schema reads it): `equals: 'true'` on a checkbox, which holds a boolean, `in: ['golf']` on a select with no `golf` option, or `contains: 'golf'` on a checkbox group without it. An empty value passes where it is compared with the field's whole value (`''` or `null` for `equals` and `not_equals`, an `''` item of `in` and `not_in`), and a field whose value schema cannot answer is not checked. And it warns, once per form, for a constraint whose `field` resolves to no field the form declares; it is a warning, since a host may render such a field itself.

Constraint `field` takes a root anchor: `$.country` names the top-level `country` from inside a group or an array row, which a bare name (a sibling) and a dotted name (a path from the root, so never a top-level name) cannot. Cross-field validation references take it too. `validateForm` now refuses a field name with a `$` segment, such as `$` or `address.$`; values and payload keys may still use `$`.

```ts
// inside the field set `address`, reading the top-level `country`
{ field: '$.country', operator: 'equals', value: 'CH', $type: 'show' }
```

One change `validateForm` cannot catch, since `contains` is valid on a list field: `contains: 'sp'` held for `['sports']` as a substring of the unwrapped item, and now asks for the item `'sp'`.

Edge results that changed: `not_contains` holds for an object source value, and checks a source list of any length item by item, as the opposite of `contains`; `contains` no longer reads a number as text, so `contains: '2'` does not hold for `123`; and `greater_than` and `less_than` hold only for a number or text that reads as one, so `''`, `null` and `[]` are no longer read as `0` and `less_than: 18` no longer holds for an empty field.
