---
'@schema-engine/forms-radiant': patch
---

A server-rendered form keeps what the user changed before the scripts loaded or before the app assigned the engine: choices, slider values, dropped files and array rows are no longer replaced by the server's or the config's values. A read-only field goes back to what the server printed, a read-only combobox prints `readonly`, and a multiple choice seeds its default as a list, not comma-joined text.
