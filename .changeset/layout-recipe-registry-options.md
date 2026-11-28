---
'@schema-engine/layout': minor
---

Layout adds to its API and raises its `zod` floor to `^4.5.0`. Nothing else in it breaks.

- `createRecipeRegistry(protocol, recipes, options?)` takes the registry options of `@schema-engine/registry` as a third argument, such as `{ hint }`, the sentence that ends the message of an unregistered recipe `$type`.
- Recipe protocol violations, slot defaults that their slot schema rejects, slot defaults or appearance axes on a slot the recipe does not declare, and slot declarations that disagree with the recipe's slot schemas throw `RegistryError` with the code `'invalid-declaration'`, where 0.5 threw a plain `Error`. A slot schema that does not implement Standard Schema throws `'invalid-schema'`. The error identifies the recipe by `kind: 'Recipe'` and its `$type`, and its message is unchanged.
- New entry `@schema-engine/layout/testing` exports `findSubgridChainBreaks(root)`, a DOM check for a renderer's tests that returns one sentence per break in a subgrid's chain to its grid (a box without `GRID_SUBGRID_CLASS`, a subgrid without `data-se-theme`, a subgrid with no grid above it), so a wrapper that silently drops the subgrid's tracks fails `expect(findSubgridChainBreaks(container)).toEqual([])`. The main entry keeps no DOM types.
