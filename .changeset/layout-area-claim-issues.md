---
'@schema-engine/layout': patch
---

`areaClaimIssues(grid, items, options?)` is exported: the check that every item's `area` is drawn by the grid's template at each breakpoint and that every drawn area is claimed, which forms ran privately. It returns `LayoutIssue`s with a message clause the domain prefixes, as `gridSpanIssues` does; `options.itemNoun` and `options.unclaimedNote` let the domain word the unclaimed-area message. An item hidden at a breakpoint is not checked there, and the unclaimed-area check ignores `hidden`.

```ts
import { areaClaimIssues } from '@schema-engine/layout';

// Before: copy the check from forms (gridAreaTemplates, cascadeValues, elementAreaSlots, elementHiddenSlots, areaNames).
// After:
const issues = areaClaimIssues(grid, items, { itemNoun: 'field' });
```
