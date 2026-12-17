---
'@schema-engine/forms': patch
---

The warning for a multi-step form without `view` and without a registered default wizard recipe, and the authoring catalog text that describes it, now say how to silence it: register the `bare-controls` recipe, which a renderer that owns its navigation binds with its own render, or set an explicit `view.$type`.
