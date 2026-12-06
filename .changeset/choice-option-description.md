---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
---

- An option of `radio`, `checkbox-group`, `select` and `combobox` takes an optional `description`, text about the option read after its label: `ChoiceOptionSchema` gains the key. Before, a `description` on an option was dropped without a word. The value reads only `value` and `disabled`, so it is unchanged.
- The shadcn registry's `radio` and `checkbox-group` (Base UI, Radix and React Aria) render an option's `description` under its label, linked by `aria-describedby` to that option's control, so the label alone stays its name. `select` and `combobox` render it in the listbox option, and the trigger or input shows the label only; the Radix `combobox` still renders its own option list, without it. Re-run `shadcn add` to update the copied widgets. Forms Radiant does not render `description` yet.
