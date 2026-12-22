---
'@schema-engine/forms': patch
'@schema-engine/forms-react': patch
---

A derived result read inside a Suspense boundary that hydrates after the form mounted no longer causes a hydration mismatch. The runtime gains `getServerDerived(id)`, the result as it was before mount, for a renderer's server snapshot.
