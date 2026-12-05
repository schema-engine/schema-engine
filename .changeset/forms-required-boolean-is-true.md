---
'@schema-engine/forms': minor
---

`required` on a boolean value now means `true`, as on a native required checkbox. Before, a required `checkbox` or `switch` left unticked (`false`) passed, so a required consent box could be submitted unticked. Now the field reports `required` and the form does not submit until it is ticked. This holds for every `false` a `required` field holds, so a custom input whose answer can be `false` (a yes or no toggle with boolean values) can no longer answer `required` with `false`: give it string or number values, or drop `required`. `false` is still a value for the `is_empty` and `is_not_empty` constraint operators and for `relate`.
