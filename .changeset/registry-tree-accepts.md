---
'@schema-engine/registry': minor
---

A child path says which `$type`s it accepts and whether its slot is a list, and `safeParseTree` returns the parsed document. This breaks the `childPaths`, `safeParseNode` and `safeParseTree` APIs of 0.5:

- A child path is an object, `{ keys, accepts?, list? }`, not a list of keys. `accepts` is a closed, non-empty list of `$type`s; without it, any `$type` the lookup answers is accepted. `list: true` says the slot holds a list: a value at the path that is not an array is the issue `registry/not-a-list` (message `Expected a list of nodes.`, at the path), where 0.5 read one object as one child. `ChildPath`, `ParseOptions`, `NodeData` and `TreeRegistration` are exported as types.

    ```ts
    // before
    childPaths: [['sections'], ['engine', 'controls']];
    // after
    childPaths: [{ keys: ['sections'], accepts: ['section'], list: true }, { keys: ['engine', 'controls'] }];
    ```

- `path` moved into an options object, and `accepts` joined it. `{ accepts }` restricts the node, or the root of a tree; an empty list throws.

    ```ts
    // before
    safeParseNode(registry, node, ['children', index]);
    safeParseTree(registry, root, ['doc']);
    // after
    safeParseNode(registry, node, { path: ['children', index] });
    safeParseTree(registry, root, { path: ['doc'], accepts: ['page'] });
    ```

- `ParsedNode.data` holds the data of its children at each child path, and `tree.data` is the parsed document, typed per path (the root narrows from a literal `accepts`). `ParsedNode.children` is a list of `{ keys, nodes }`, one per declared path in declaration order, not a record keyed by the dotted path. Every `nodes` is a list: in 0.5 a slot that held one object gave a single `ParsedNode`, so read `nodes[0]`, or the typed `data`.

    ```ts
    // before
    const controls = tree.children['engine.controls'];
    // after
    const controls = tree.children.find(
    	({ keys }) => keys.length === 2 && keys[0] === 'engine' && keys[1] === 'controls',
    )?.nodes;
    // or read the typed data
    const same = tree.data.engine.controls;
    ```

- The parent schema declares every child key, and a tree schema keeps `$type` in its output and the slot as the document has it. A schema whose output drops, renames or resizes the slot, or changes the node's `$type`, is a bug of the registration: `safeParseTree` throws a `RegistryError` with the code `'schema-changes-type'` or `'schema-breaks-child-path'` (`childPath`). A parent schema that rejects a child (a `$type` literal in the slot, say) is a schema issue of the document, not a `RegistryError`. Restrict a slot with `accepts` instead.

    ```ts
    // before: the slot passed through a loose schema, or its $type was restricted there
    schema: z.looseObject({ $type: z.literal('page') }),
    childPaths: [['sections']],
    // after: the slot declared and opaque, restricted by accepts
    schema: z.object({ $type: z.literal('page'), sections: z.array(z.unknown()) }),
    childPaths: [{ keys: ['sections'], accepts: ['section'], list: true }],
    ```

- The compiler checks the declarations. `createRegistry` and `createMutableRegistry` report a key the schema does not declare as `childPathNotInSchema`, a property other than `keys`, `accepts` and `list` as `childPathUnknownProperty` (for an inline list), and `list: true` over a slot the schema types as no array as `listPathNotAnArray`. `safeParseTree` reports a registration whose output declares no `$type` (`schemaOutputWithoutType`) and an `accepts` name the lookup lacks (`acceptsUnknownType`). `CheckChildPaths` is exported, the type a domain package applies to its own registrations.
- `createRegistry` and `createMutableRegistry` throw `RegistryError` `'invalid-child-paths'` for an entry with another property, a `list` other than `true`, and an empty or repeating `accepts`.
- A child path is compared key by key. In 0.5 `['a.b']` and `['a', 'b']` counted as one path declared twice; now they are two different paths.
- The issues the registry creates carry a namespaced `code`, typed as the new `RegistryIssue`: `registry/not-an-object`, `registry/missing-type`, `registry/unregistered-type` (`received`), `registry/not-accepted` (`expected`, `received`), `registry/not-a-node`, `registry/not-a-list` and `registry/contains-itself`. Messages of the issues 0.5 already created are unchanged, and an issue from a schema is untouched.
