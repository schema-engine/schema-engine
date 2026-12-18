---
'@schema-engine/forms-radiant': patch
---

The server markup now prints the start value of a checkbox, a switch, a textarea and a one-time code: a box that starts on is printed checked, a textarea prints its text and each slot of a code prints its character, so the first paint and a post with JavaScript off carry them. A start value the form refuses prints nothing, as before.
