---
'@schema-engine/forms': patch
---

The warning for a multi-step form without `view` and without a registered default wizard recipe now says how to silence it: register the `bare-controls` recipe, which a renderer that owns its navigation binds with its own render, or set an explicit `view.$type`.
