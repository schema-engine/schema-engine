---
'@schema-engine/forms-react': patch
---

In a Radix app the date, date range and phone country buttons now render (they were empty), the multiple combobox opens its list in view, its chips remove their own option and not while disabled, and the registry type-checks. The Radix slider is now the registry's own, over `radix-ui`, so its thumb is named by the field label; restyle it in the copied file if your `ui/slider` was customized.
