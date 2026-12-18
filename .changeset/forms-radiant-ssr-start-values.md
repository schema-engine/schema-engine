---
'@schema-engine/forms-radiant': patch
---

The server markup now shows the start value of a checkbox, a switch, a textarea and a one-time code on first paint, and the browser adopts it: a box that starts on is printed checked, a textarea prints its text and each slot of a code prints its character. With JavaScript off, a post carries the default of the native controls (checkbox, switch and textarea included); the one-time code, select and combobox post once their scripts run. A start value the form refuses prints nothing, as before.
