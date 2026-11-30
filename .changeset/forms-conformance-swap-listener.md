---
'@schema-engine/forms': patch
---

The swap case of the form state container conformance suite in `@schema-engine/forms/testing` checks the snapshot its one update notified with after the swap, and unsubscribes. It used to assert inside the listener and leave it subscribed, so a store that failed the case also failed the validation it ran afterwards, and logged an `AssertionError` that failed no test.
