---
'@schema-engine/registry': patch
---

Adds `repeatedIdentityIssues(identities, options?)`, the `Identity` type and the `registry/duplicate-identity` issue code. It checks a list of keys that must not repeat and returns one issue at each repeat, naming where the key was first used, so a domain or a host (from `refine`) does not write the check again.
