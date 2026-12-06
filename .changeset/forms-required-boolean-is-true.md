---
'@schema-engine/forms': minor
---

`required` on a checkbox or a switch now means ticked, as on a native required checkbox. Before, a required `checkbox` or `switch` left unticked (`false`) passed, so a required consent box could be submitted unticked. Now the field reports `required` and the form does not submit until it is ticked, and the submission schema refuses `false` for it as well (`not: { const: false }` in its JSON Schema).

Whether `false` is an answer is the element's to say, not the value type's: a registration whose `false` means unchecked sets `falseIsUnanswered: true` beside `value`, as the `checkbox` and `switch` contracts do. On any other element `false` is an answer, so a yes or no input of your own with boolean values still answers a required question with `false`. The engine records the flag on the normalized element, and the container hands it to the rule's handler as `context.falseIsUnanswered` (`createValidationContext({ falseIsUnanswered })` sets it on a scope you build). `false` is still a value for the `is_empty` and `is_not_empty` constraint operators and for `relate`.
