---
'@schema-engine/forms': minor
---

The config issues `validateForm` and `safeValidateForm` find themselves, and a rule handler that throws while it is built, carry a stable `code` and the offending data as `params`, as a schema's and the registry's issues already did, so a host can word a config refusal in its own language instead of matching the English `message`, which stays the default:

| `code`                               | `params`                                                           |
| ------------------------------------ | ------------------------------------------------------------------ |
| `forms/reserved-segment`             | `{ segment, name }` on a name, `{ segment, key }` on a payload key |
| `forms/digit-segment`                | `{ segment, name }`                                                |
| `forms/payload-names-field`          | `{ key }`                                                          |
| `forms/duplicate-step-id`            | `{ id }`                                                           |
| `forms/duplicate-element-id`         | `{ id }`                                                           |
| `forms/duplicate-rule-id`            | `{ id }`                                                           |
| `forms/first-step-constraints`       | `{}`                                                               |
| `forms/step-constraint-source`       | `{ step, field }`                                                  |
| `forms/unresolved-constraint-source` | `{ field, operator, resolved }`                                    |
| `forms/constraint-kind`              | `{ field, operator, kind, use }`                                   |
| `forms/constraint-value`             | `{ field, operator, value }`                                       |
| `forms/constraint-text-value`        | `{ field, operator, value }`                                       |
| `forms/contradictory-bounds`         | `{ type, lowerKey, lower, upperKey, upper }`                       |
| `forms/no-child-path`                | `{ type }`                                                         |
| `forms/rule-not-built`               | `{ type, reason }`                                                 |
| `forms/recipe-step-count`            | `{ recipe, kind, steps }`                                          |
| `forms/no-steps`                     | `{}`                                                               |
| `forms/foreign-normalized`           | `{ formId }`                                                       |

`forms/reserved-segment` covers a field name segment or payload key that starts with `__` (such as `__metadata`), `__proto__`, `constructor`, `prototype` and, in a name, `$`; an all-digit name segment is `forms/digit-segment`. `FormConfigIssueParams` types the `params` of each code, `FormConfigIssueCode` is the union of the codes, and `FormConfigIssue` narrows an issue's `params` by its `code`. The grid and appearance checks carry no code yet, and forms' own schema refinements (`style`, a masked input's mask) keep Zod's `custom`.

Before, these issues had no `code` and no `params`; code that read an absent `code` as "the engine found it" reads the `forms/` prefix instead.
