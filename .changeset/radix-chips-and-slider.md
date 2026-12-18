---
'@schema-engine/forms-react': patch
---

The Radix combobox's chips now remove their option when its value differs from its label, and not while disabled. The Radix slider is now the registry's own, over `radix-ui`, so its thumb is named by the field label; restyle it in the copied file if your `ui/slider` was customized.
