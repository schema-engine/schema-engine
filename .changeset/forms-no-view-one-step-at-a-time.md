---
'@schema-engine/forms': patch
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': patch
---

A multi-step form with no `view` now shows one step at a time in React and Radiant, as its runtime walks it. A form gets no view when the default wizard recipe (`bare-controls`) is not registered, and `validateForm` warns. The renderers painted every step on one page, while the runtime treated the form as a wizard: submit on the first step acted as Next for a step the user could not see, and triggers ran only that step's actions. Now only the current step is painted, and submit, or Enter in a field, moves to the next one. A single-step form, and a form whose view is a single-step or wizard recipe, render as before.

`isOnePage(recipe)` of `@schema-engine/forms` holds the rule: only a single-step recipe puts every step on one page. `getRenderableSteps` and the runtime both use it, and a custom renderer that decides which steps to show can call it too.
