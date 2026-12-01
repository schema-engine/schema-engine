---
'@schema-engine/forms': patch
---

`validateForm` points an area claim issue at the key that set the claim: a field whose `grid.responsive.default.area` overrides its `grid.area` with an area the template does not draw is reported at `['grid', 'responsive', 'default', 'area']`, no longer at `['grid', 'area']`.
