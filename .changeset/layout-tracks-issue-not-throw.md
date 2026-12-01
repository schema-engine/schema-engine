---
'@schema-engine/layout': patch
'@schema-engine/forms': patch
---

`validateForm` reports a form or step grid that sets `columns: 'tracks'` under a layout theme that declares no `grid.tracks`, at the `columns` key that sets it, where that value is in effect (a top-level `'tracks'` that `responsive.default` overrides is not reported) (`Form grid sets columns 'tracks' but the theme declares no grid.tracks ...`). A document is data, so the mistake is reported by validation and does not crash rendering. Layout exports `gridTracksIssues(grid, theme.grid)` for other domains, returning `LayoutIssue`s like `gridSpanIssues`.
