---
'@schema-engine/forms': minor
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': patch
---

`findChoiceOption`, `pickChoiceValues`, `hasSettledOptions` and `isSameChoice` are exported: the rule every renderer uses to match a choice widget to the values its options declare. A pick in a multiple choice now drops a held value that no enabled option holds, which the form already refused, once the list is settled (a list still on its way or failed keeps it).
