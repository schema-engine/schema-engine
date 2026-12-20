---
'@schema-engine/forms-react': patch
---

A shadcn install now brings items and packages of one release: each registry item names the tag of its release on the items it depends on, and asks for the matching version range of `@schema-engine/forms`, `forms-react`, `layout`, `actions` and `registry`, so an app on an older package is upgraded with the items. Pin a release with `shadcn add 'schema-engine/schema-engine/schema-form#@schema-engine/registry@<version>'`.
