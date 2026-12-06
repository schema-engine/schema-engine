---
'@schema-engine/forms': minor
---

Constraints take `greater_than_or_equal` and `less_than_or_equal`, the inclusive forms of `greater_than` and `less_than`. "4 stars or more" on a rating with half stars was `greater_than: 3`, which also held for `3.5`; it is now `greater_than_or_equal: 4`.

```ts
{ field: 'rating', operator: 'greater_than_or_equal', value: 4, $type: 'show' }
```

They read values as the other comparisons do: a number, or text that reads as one, on either side, so an empty field holds for neither. `validateForm` refuses them where it refuses the other comparisons (on a list field, a boolean field or an array of records, and with a `value` that is not a number), and the constraint's JSON Schema lists them. A host that keeps a list of every operator, such as a form builder's operator picker checked against the contract, adds both to it.
