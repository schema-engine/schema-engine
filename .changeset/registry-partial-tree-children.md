---
'@schema-engine/registry': minor
---

`safeParseTree` gives the same typed `children` on failure as on success, so a check over a document's children is written once. The `children` of a `PartialNode` are the tuple of a `ParsedNode`'s, one `{ keys, nodes }` per declared child path in declaration order, with literal `keys` and `nodes` narrowed by the path's `accepts`. A partial node also has `data`, its composed data, which is `undefined` when something below the node failed; it keeps `output`, its own schema output.

```ts
import type { ParsedNode, PartialNode } from '@schema-engine/registry';

// Before: a partial node had untyped children and no data, so each check was written twice.
// After: one function reads the success tree and the partial tree.
function titles(node: ParsedNode<Registration> | PartialNode<Registration>): string[] {
	return node.children.flatMap(({ nodes }) => nodes.flatMap((child) => [child.$type, ...titles(child)]));
}

const result = safeParseTree(registry, document, { accepts: ['page'] });
if (result.tree) titles(result.tree);
```

A check that told the two trees apart with `'data' in node` now sees `data` on both: test `'output' in node` for a partial node. `tree.data` on the failure branch is no longer a type error; it is `undefined` for a node whose subtree failed, and the parsed document exists only when `success` is `true`.
