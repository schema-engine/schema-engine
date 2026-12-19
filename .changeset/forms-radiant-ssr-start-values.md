---
'@schema-engine/forms-radiant': patch
---

The server markup now shows the start value of a checkbox, switch, textarea and one-time code on first paint, nothing for a value the form refuses, and the browser adopts it. With JavaScript off, a post carries the default of the checkbox, switch and textarea, while the one-time code, select and combobox post once their scripts run.
