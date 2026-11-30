---
'@schema-engine/layout': patch
---

The layout docs and skill correct the custom property table and say which `--se-*` properties are the stable contract. Items clamp a `span` to `--se-grid-track-count`, which the stylesheet declares on every grid, and not to `--se-grid-tracks`, which the renderer writes; the table now says so, and a docs test checks that every property in it is one the helpers write. The docs also say that breakpoint names are positions in container mode, and add guidance on choosing between a subgrid and container-derived tracks: a parent that draws `areas` rejects a subgrid, containment breaks a subgrid chain, grids in wrappers of equal width already share tracks, and a wrapper's padding shifts the width a breakpoint measures.
