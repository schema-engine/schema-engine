---
'@schema-engine/forms': patch
---

A list's `minItems` and `maxItems` attributes are now checked, on `arrayElements` and on any container with `containerKind: 'array'`. Before, only explicit `minItems` and `maxItems` rules were checked, so a form whose list was below `minItems` submitted. Now validation reports `minItems` or `maxItems` at the list, and `engine.submissionSchema` rejects such a list, with `minItems` and `maxItems` in its JSON Schema. A rule of the same `$type` on the list replaces the attribute's, with its own `value`, `message` and `severity`, and the submission schema holds the list to the same rules. A `maxItems` rule now passes a list that has no value.

A list with no value now has no row fields, as an empty list already had none. Before, a required field inside the rows of such a list reported `required` at a path like `people.who`, which no control renders, so the form could not submit and showed nothing. Now nothing is reported inside it. To ask for at least one row, set `minItems: 1`, which reports at the list.
