---
'@schema-engine/forms': minor
---

An empty plain object `{}` is empty: the `required` rule refuses it, `is_empty` holds for it, the `relate` assertions count it as unfilled and an `async` rule skips it, as each already did for `[]`. Only a plain record with no own key counts; a `Date`, a `File` or a class instance is a value. A required object-valued field, such as a map of text per locale, no longer accepts `{ copy: {} }`. The submission schema is unchanged: an empty object is a value its field's value schema checks, and only `''` and `null` skip the value schema of an optional field.
