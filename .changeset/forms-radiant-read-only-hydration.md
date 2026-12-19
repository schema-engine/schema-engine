---
'@schema-engine/forms-radiant': patch
---

A server-rendered form keeps the checkbox group and radio picks and the dropped files made before the scripts load, and puts a read-only field back to what the server printed. A read-only combobox now prints `readonly` on its input. Every app carries this code, about 0.3 kB gzip, even one that renders only on the client.
