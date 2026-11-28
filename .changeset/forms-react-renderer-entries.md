---
'@schema-engine/forms-react': minor
---

The entries follow the renderer layout shared with forms-radiant: `.`, `/primitives`, `/debugger` and `/debugger.css` mean the same in both, and forms-react adds `/hooks`. Each export has one import path.

- `FormDebugger` moves from `@schema-engine/forms-react/components/form-debugger` to `@schema-engine/forms-react/debugger`, and its styles from `@schema-engine/forms-react/global.css` to `@schema-engine/forms-react/debugger.css`. `global.css` held only the debugger's styles, so nothing else needs loading. The `style` field of the package is removed with it.
- `ViewProvider` moves from `@schema-engine/forms-react/contexts`, which is removed, to `@schema-engine/forms-react/primitives`.
- `FormEngineContext`, `FormEngineContextValue` and `createFormEngineContextValue` are no longer exported: read the engine with `useFormEngine` or `useOptionalFormEngine` from `@schema-engine/forms-react/hooks`.
- `@schema-engine/forms-react/hooks` no longer re-exports what `@schema-engine/forms` declares, the names `@schema-engine/forms-react/contexts` re-exported come from `@schema-engine/forms/recipes`, and `SubmissionState` and `ViewContextValue`, which renamed two of those, are gone:

| Before (from `@schema-engine/forms-react/hooks`)                                                                                   | After                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `FORM_ROOT`                                                                                                                        | `FORM_ROOT` from `@schema-engine/forms/state-container`    |
| `FieldArrayValue`, `FormIssueFormatter`, `FormStateError`, `FormStateErrorsInput`, `FormStateIssue`, `FormSubmissionIssue` (types) | the same names from `@schema-engine/forms/state-container` |
| `FormValues`, `FormSubmitHelpers`, `SubmissionStatus` (types)                                                                      | the same names from `@schema-engine/forms`                 |
| `SubmissionState` (type)                                                                                                           | `FormSubmissionState` from `@schema-engine/forms`          |

| Before (from `@schema-engine/forms-react/contexts`) | After                                              |
| --------------------------------------------------- | -------------------------------------------------- |
| `ViewContextValue` (type)                           | `ViewModel` from `@schema-engine/forms/recipes`    |
| `ViewNavigation`, `ViewStep` (types)                | the same names from `@schema-engine/forms/recipes` |

A copied shadcn `form-submission-alert.tsx` imports `FORM_ROOT` from `@schema-engine/forms/state-container`: run `shadcn add` for the item again, or change the import by hand.

```diff
- import { FormDebugger } from '@schema-engine/forms-react/components/form-debugger';
- import '@schema-engine/forms-react/global.css';
+ import { FormDebugger } from '@schema-engine/forms-react/debugger';
+ import '@schema-engine/forms-react/debugger.css';
- import { ViewProvider } from '@schema-engine/forms-react/contexts';
+ import { ViewProvider } from '@schema-engine/forms-react/primitives';
- import { FORM_ROOT, type FieldArrayValue, type SubmissionState } from '@schema-engine/forms-react/hooks';
+ import { FORM_ROOT, type FieldArrayValue } from '@schema-engine/forms/state-container';
+ import type { FormSubmissionState } from '@schema-engine/forms';
```
