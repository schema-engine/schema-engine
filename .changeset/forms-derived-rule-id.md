---
'@schema-engine/forms': minor
---

Breaking: `validateForm` refuses an authored rule that takes the id of a rule the element derives without taking its place, such as `{ $type: 'pattern', id: 'complete-code' }` on an `input-otp`. The normalized form held two rules with one id and failed when validated again. The issue is `forms/duplicate-rule-id` at the authored rule. To migrate, give that rule another id, or make it a `minLength` at least as long as the code, which replaces the complete-code rule.
