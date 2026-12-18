---
'@schema-engine/forms': patch
---

An app bundles less of the package: `createFormRuntime` and `@schema-engine/forms/state-container` no longer hold the schemas that describe an authored form (including the container child schema), and an app that imports one default element contract no longer holds the schemas of the others.
