---
'@schema-engine/forms-react': patch
---

In the shadcn registry, a multiple select says which options are chosen and stays open over picks (a Radix one takes the keyboard into its list), the Base UI and Radix comboboxes name their list and popup by the field label, and the React Aria combobox's open and chip remove buttons work. A read-only or disabled select or combobox closes its list, changes nothing and no longer calls your `onChange`. Re-add your choice and slider fields, and the select and combobox element items together with their primitives (the select installs a new `multiple-select` one), or the field fails to type-check on `labelId`.
