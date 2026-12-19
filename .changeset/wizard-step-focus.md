---
'@schema-engine/forms': minor
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': patch
---

A wizard keeps keyboard focus when the step changes: after Next, Previous or a jump, both renderers focus the new step's container, announced by its title, instead of dropping focus to the page. The runtime host gains an optional `focusStep(id)`, and each step carries `data-se-step-title`. Focus moves only when it is on the page body or in the form outside the new step.
