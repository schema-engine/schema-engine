---
'@schema-engine/actions': minor
---

`parseActions` refuses an `id` that another entry of the same list already has, a group member counting in the list around it, with a `registry/duplicate-identity` issue at the later entry's `id`; `ActionDispatcher.dispatch` rejects an assembled sequence with a repeated `id` before any handler starts. `parseActions` also takes `path` and `scope` options, and `actionIdentities` is exported. Before, `[{ "id": "save", ... }, { "id": "save", ... }]` parsed and its results could not be told apart by `actionId`; now rename one of them, `{ "id": "save-draft", ... }`.
