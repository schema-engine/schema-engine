---
'@schema-engine/forms-react': patch
---

In the shadcn registry, a multiple select now says which options are chosen and stays open over picks, a Radix one takes the keyboard into its list, and the Base UI and Radix comboboxes name their list and popup by the field label, a Radix one marking its chosen options. Re-add the select and combobox items to get them; the select installs a new `multiple-select` primitive.
