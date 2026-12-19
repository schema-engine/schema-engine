---
'@schema-engine/forms': minor
'@schema-engine/forms-radiant': patch
---

`findChoiceOption`, `pickChoiceValues`, `hasSettledOptions` and `isSameChoice` are exported for a choice widget of your own: the rule by which every renderer matches a control's choices to the values its options declare. A pick among several keeps the order of the values the form holds and adds new ones at the end, so a Forms Radiant checkbox group submits its values in the order picked, not in the order of its options.
