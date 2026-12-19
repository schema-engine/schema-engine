---
'@schema-engine/forms-react': patch
---

In the shadcn registry, a multiple select now says which options are chosen and stays open over picks, a Radix one takes the keyboard into its list, the Base UI and Radix comboboxes name their list and popup by the field label, and a disabled or read-only field closes its list and no longer calls your `onChange`. Re-add your choice and slider fields; re-add the select and combobox element items together with their primitives (the select installs a new `multiple-select` one), since re-adding only the form field fails to type-check on `labelId`.
