---
'@schema-engine/forms': patch
---

`collectStartValues(engine, config, defaults)` treats `defaults` of `null` as no defaults, as it does `undefined`. Forms Radiant passes its `defaultValues` element property, which is `null` when unset, and every form rendered without `defaultValues` logged "The defaultValues of these fields do not match what the form declares and are dropped: '(form)': Expected an object."
