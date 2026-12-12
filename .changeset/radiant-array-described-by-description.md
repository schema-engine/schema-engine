---
'@schema-engine/forms-radiant': patch
---

The fieldset of an array element now names the array's description in `aria-describedby`, before its error, so the description is read with the array as it is with every other element. The description takes the id `<id>-description`; before, the fieldset named only the error.
