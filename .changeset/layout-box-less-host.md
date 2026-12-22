---
'@schema-engine/layout': minor
---

`GRID_CONTENTS_CLASS` (`se-grid-contents`) marks a host that has no box: the grid places the host's children as its own, and `findSubgridChainBreaks` does not report the host. It replaces `placementOnly` on `gridElement`, which is deprecated.
