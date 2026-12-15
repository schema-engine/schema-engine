---
'@schema-engine/forms-radiant': patch
---

A server-rendered select, combobox, radio group, checkbox group and slider now hydrate on the markup the server printed instead of rendering their control again, and a combobox prints its chosen label in its input on the server. The Server rendering page shows how to render a form to a string outside Ecopages, through Radiant's render bridge.
