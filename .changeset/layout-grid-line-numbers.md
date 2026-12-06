---
'@schema-engine/layout': minor
---

An item's `grid.column` and `grid.row` take a number only as a CSS grid line number: a whole number other than 0, negative to count from the end. A fraction such as `column: 1.5`, or `0`, now fails the config instead of writing a line CSS ignores; a CSS line value as text (`'1 / 3'`, `'span 2'`) is unchanged. Breaking: give such an item a whole line number, or a line value as text.
