---
'@schema-engine/layout': patch
---

`grid.span` accepts `'all'`, which spans every track of the grid in every `columns` mode, `'auto'` included, and passes the span checks. It replaces a raw `column: '1 / -1'` for a full-width row on a numeric grid.

```ts
// Before: not clamped, and skips gridSpanIssues.
const row = { grid: { column: '1 / -1' } };
// After:
const full = { grid: { span: 'all' } };
```
