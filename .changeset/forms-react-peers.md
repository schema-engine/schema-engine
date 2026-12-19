---
'@schema-engine/forms-react': patch
---

Docs: the README, quick start and skill say that `@schema-engine/actions` and `@schema-engine/registry` in the install command are peers of `@schema-engine/forms`, which `@schema-engine/forms-react` does not import itself, and that the `onChange` option of a controlled field also hears a single value it already holds, never a list it already holds.
