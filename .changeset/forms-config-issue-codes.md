---
'@schema-engine/forms': minor
---

The issues `validateForm` and `safeValidateForm` find themselves carry a stable `code` and the offending data as `params`, as a schema's and the registry's issues already did, so a host can word a config refusal in its own language instead of matching the English `message`, which stays the default:

| `code`                         | `params`                                      |
| ------------------------------ | --------------------------------------------- |
| `forms/reserved-segment`       | `{ segment, name? }` (`name` on a field name) |
| `forms/digit-segment`          | `{ segment, name }`                           |
| `forms/payload-names-field`    | `{ key }`                                     |
| `forms/duplicate-step-id`      | `{ id }`                                      |
| `forms/first-step-constraints` | `{}`                                          |
| `forms/step-constraint-source` | `{ step, field }`                             |
| `forms/constraint-kind`        | `{ field, operator, kind, use }`              |
| `forms/constraint-value`       | `{ field, operator, value }`                  |
| `forms/constraint-text-value`  | `{ field, operator, value }`                  |
| `forms/contradictory-bounds`   | `{ type, lowerKey, lower, upperKey, upper }`  |
| `forms/no-child-path`          | `{ type }`                                    |
| `forms/recipe-step-count`      | `{ recipe, kind, steps }`                     |
| `forms/no-steps`               | `{}`                                          |
| `forms/foreign-normalized`     | `{ formId }`                                  |

`forms/reserved-segment` covers a field name segment or payload key that starts with `__` (such as `__metadata`), `__proto__`, `constructor`, `prototype` and, in a name, `$`; an all-digit name segment is `forms/digit-segment`. `FormConfigIssueCode` is the union of these codes. The grid and appearance checks carry no code yet.

Before, these issues had no `code` and no `params`; code that read an absent `code` as "the engine found it" reads the `forms/` prefix instead.
