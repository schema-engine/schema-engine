# @schema-engine/registry

## 0.12.1

No changes in this release.

## 0.12.0

No changes in this release.

## 0.11.0

### Patch Changes

- An async rule in the `string`, `date` or `number` category is now asked once per validation and keeps the `params` of its answer ([#765](https://github.com/schema-engine/schema-engine/issues/765)). A Zod schema with an asynchronous check no longer starts it twice each time it is validated, which left an unhandled rejection that could end a Node server. ([#779](https://github.com/schema-engine/schema-engine/pull/779))

## 0.10.0

### Minor Changes

- An element may bind a prop to a derivation: list it in `bindable` on `defineStatic` or `defineInput`, write `{ $from, path? }` where the document takes a literal, and `render` receives the resolved prop plus a `derived` map of its result (`resolveBoundProps` does the same in a renderer of your own). `RegistryError` has a new code, `invalid-bindable`, and `bound-id` and `bound-overlay` are now reserved appearance axis names. ([#715](https://github.com/schema-engine/schema-engine/pull/715))

### Patch Changes

- The shipped agent skills and the registry README are corrected against the code: install commands list every peer dependency, and signatures, issue codes and behaviour statements match the packages. ([#721](https://github.com/schema-engine/schema-engine/pull/721))
- The registry README, the registry and layout agent skills and the `resolve` option documented in the registry's types no longer read zod's `core` or `locales` namespace as a value: they import `$ZodType` from `zod/v4/core`, so an app that copies them does not bundle every zod locale. ([#695](https://github.com/schema-engine/schema-engine/pull/695))

## 0.9.1

No changes in this release.

## 0.9.0

### Patch Changes

- `safeParseTree` takes a `refine` option for a rule that spans nodes, such as ids unique across the document. Its issues join the registry's own in `issues`, and `ParseTreeOptions` is exported. ([#648](https://github.com/schema-engine/schema-engine/pull/648))
- Adds `repeatedIdentityIssues(identities, options?)`, the `Identity` type and the `registry/duplicate-identity` issue code. It checks a list of keys that must not repeat and returns one issue at each repeat, naming where the key was first used, so a domain or a host (from `refine`) does not write the check again. ([#650](https://github.com/schema-engine/schema-engine/pull/650))
- The skill's `SKILL.md` names each docs page's Markdown at `/docs/<section>/<page>.md`, the address the docs site serves it at, in place of `/docs-llm/<section>/<slug>.md`. ([#640](https://github.com/schema-engine/schema-engine/pull/640))

## 0.8.1

### Patch Changes

- The packages no longer ship `CHANGELOG.md`; each README links the changelog on GitHub. ([#636](https://github.com/schema-engine/schema-engine/pull/636))

## 0.8.0

- New error code `'action-arguments-not-an-object'` ([#503](https://github.com/schema-engine/schema-engine/pull/503)); a JSON config keeps an own `__proto__` key when copied ([#559](https://github.com/schema-engine/schema-engine/pull/559)).

## 0.7.0

### Minor Changes

- [#477](https://github.com/schema-engine/schema-engine/pull/477) [`15c9959`](https://github.com/schema-engine/schema-engine/commit/15c9959004cabae87d258d51373b27ccc3ef949b) Thanks [@andeeplus](https://github.com/andeeplus)! - `exportTreeSchema` throws for a schema its default `resolve` cannot write, instead of listing it as an open node. A schema with no `~standard.jsonSchema`, such as any `zod/mini` schema, used to be exported as `{ type: 'object', properties: { $type: { const } } }`, so the document accepted anything under that `$type` and nothing said so. The default now throws a `RegistryError` with the new code `'schema-without-json-schema'`, which names the `$type`.

    ```ts
    import { exportTreeSchema } from '@schema-engine/registry';

    // Before: a zod/mini registration was listed as an open node, silently.
    exportTreeSchema(registry);

    // After: that call throws RegistryError 'schema-without-json-schema' for the first such $type.
    // Convert the schemas yourself (Zod's own converter reads classic and mini schemas):
    exportTreeSchema(registry, {
    	resolve: (schema, { io, target }) =>
    		schema instanceof z.core.$ZodType ? z.toJSONSchema(schema, { io, target }) : undefined,
    });

    // Or keep the open nodes, now on purpose:
    exportTreeSchema(registry, { resolve: () => undefined });
    ```

    A `resolve` of your own that returns `undefined` still lists the schema as an open node. Only the default changed.

- [#477](https://github.com/schema-engine/schema-engine/pull/477) [`b150e0a`](https://github.com/schema-engine/schema-engine/commit/b150e0ae706144a37ebac89d793c18b55d4457fa) Thanks [@andeeplus](https://github.com/andeeplus)! - `safeParseTree` gives the same typed `children` on failure as on success, so a check over a document's children is written once. The `children` of a `PartialNode` are the tuple of a `ParsedNode`'s, one `{ keys, nodes }` per declared child path in declaration order, with literal `keys` and `nodes` narrowed by the path's `accepts`. A partial node also has `data`, its composed data, which is `undefined` when something below the node failed; it keeps `output`, its own schema output.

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

- [#483](https://github.com/schema-engine/schema-engine/pull/483) [`17b345b`](https://github.com/schema-engine/schema-engine/commit/17b345b559964b684f6404b5fb462abd38e7be0e) Thanks [@andeeplus](https://github.com/andeeplus)! - `ExportSchemaContext`, the second argument of the `resolve` option of `exportTreeSchema`, carries the `$type` of the registration whose schema is being written, so a custom `resolve` can name it in the error it throws, as the default does. A `resolve` that destructures only `io` and `target` is unchanged.

    `$type` is required, so code that builds an `ExportSchemaContext` itself, such as a test that calls a `resolve` directly, passes it:

    ```ts
    // before
    myResolve(schema, { io: 'input', target: 'draft-2020-12' });
    // after
    myResolve(schema, { io: 'input', target: 'draft-2020-12', $type: 'card' });
    ```

- [#477](https://github.com/schema-engine/schema-engine/pull/477) [`d93d30e`](https://github.com/schema-engine/schema-engine/commit/d93d30e8a816249d526f875875277cfbccd7e333) Thanks [@andeeplus](https://github.com/andeeplus)! - The Schema Engine packages that an app shares between packages are now peer dependencies, so an install holds one copy of each. A second copy of `@schema-engine/registry` would have its own `RegistryError`, so `instanceof RegistryError` failed for an error thrown from the other copy; the layout theme brand already guarded against duplicates for the same reason.

    - `@schema-engine/registry` is a peer dependency of `@schema-engine/layout`, `@schema-engine/actions`, `@schema-engine/forms` and `@schema-engine/forms-radiant`.
    - `@schema-engine/layout` and `@schema-engine/actions` are peer dependencies of `@schema-engine/forms`.
    - None of them is a regular dependency any more. Install the packages you use next to the ones they share:

    ```sh
    # Before: pnpm add @schema-engine/forms zod
    pnpm add @schema-engine/forms @schema-engine/layout @schema-engine/actions @schema-engine/registry zod

    # Before: pnpm add @schema-engine/layout zod
    pnpm add @schema-engine/layout @schema-engine/registry zod

    # Before: pnpm add @schema-engine/actions zod
    pnpm add @schema-engine/actions @schema-engine/registry zod
    ```

    A renderer takes the same set as `@schema-engine/forms` plus itself: `pnpm add @schema-engine/forms-react @schema-engine/forms @schema-engine/layout @schema-engine/actions @schema-engine/registry react react-dom zod`, and for Radiant `@schema-engine/forms-radiant` with its `@ecopages` packages. `RegistryError` carries no brand: a package manager reports a missing or mismatched peer, which is the install to fix.

### Patch Changes

- [#477](https://github.com/schema-engine/schema-engine/pull/477) [`cd58d28`](https://github.com/schema-engine/schema-engine/commit/cd58d28fbe9bc768243a1ebef9f1a1a56318304e) Thanks [@andeeplus](https://github.com/andeeplus)! - Document how Zod schemas export through `exportTreeSchema`. Classic `zod` carries `~standard.jsonSchema`, `zod/mini` does not, and a classic schema that embeds a mini one (every schema of `@schema-engine/layout` is one) throws in that converter, which Zod keeps partial so an app bundles only the flavour it uses. `z.toJSONSchema` is Zod's complete converter, so the way to export Zod schemas is `resolve: (schema, { io, target }) => (schema instanceof z.core.$ZodType ? z.toJSONSchema(schema, { io, target }) : undefined)`. Zod writes a union of primitives as a `type` list, which strict Ajv refuses unless it is created with `allowUnionTypes: true`. The `hint` of a registry reaches only an unregistered `$type` in a slot without `accepts`, or an accepted `$type` nobody registered.

## 0.6.0

### Minor Changes

- [#439](https://github.com/schema-engine/schema-engine/pull/439) [`5addcce`](https://github.com/schema-engine/schema-engine/commit/5addcceecabfc0d94580435217ce13fc566a3410) Thanks [@andeeplus](https://github.com/andeeplus)! - Errors thrown while a registry is built or bound are `RegistryError`s with a stable `code`, where 0.5 threw plain `Error`s. A `RegistryError` is still an `Error`, so `instanceof Error` keeps working. It carries `code` (`RegistryErrorCode`), `kind` (absent when the lookup is not a registry, as a function is), `$type` and, where the code needs them, `key`, `childPath` and `outerChildPath`. Branch on `code`, not on the message.

    | Code                                                                     | Thrown when                                                       |
    | ------------------------------------------------------------------------ | ----------------------------------------------------------------- |
    | `'invalid-schema'`                                                       | a registration's `schema` is not a Standard Schema                |
    | `'invalid-child-paths'`, `'duplicate-child-path'`, `'nested-child-path'` | a registration's `childPaths` breaks a rule                       |
    | `'duplicate-type'`                                                       | a `$type` repeats while `duplicates` is `'error'`                 |
    | `'unknown-binding'`, `'missing-binding'`, `'binding-overrides-contract'` | `bindRegistry` gets bindings that do not match its contracts      |
    | `'invalid-declaration'`                                                  | a domain package refuses a declaration other than the child paths |

    The messages of the 0.5 errors are unchanged, except those about the shape of `childPaths`, which describe the object form of a child path. `assertStandardSchema` on its own still throws a plain `Error`. The parse and export codes (`'schema-changes-type'`, `'schema-breaks-child-path'`, `'unreachable-child-path'`, `'unknown-accepted-type'`, `'definition-name-clash'`) are new with the APIs that throw them.

    `isStandardSchema(schema)` is exported, the check `createRegistry` runs on a registration's schema, so a domain package can test a schema of its own and throw a `RegistryError`.

    ```ts
    // before
    try {
    	createRegistry('Widget', widgets, { duplicates: 'error' });
    } catch (error) {
    	if (error instanceof Error && error.message.includes('is registered twice')) report(error);
    }
    // after
    try {
    	createRegistry('Widget', widgets, { duplicates: 'error' });
    } catch (error) {
    	if (error instanceof RegistryError && error.code === 'duplicate-type') report(error);
    }
    ```

- [#443](https://github.com/schema-engine/schema-engine/pull/443) [`612d332`](https://github.com/schema-engine/schema-engine/commit/612d33213af7d9a1d2a71ebf7ccddf8279c492c7) Thanks [@andeeplus](https://github.com/andeeplus)! - New: the JSON Schema of a whole tree of registrations, and the helpers a domain package uses to write JSON Schema itself.

    `exportTreeSchema(lookup, options)` composes the document at the JSON Schema level, so it does not depend on the validator. `lookup` is a registry or a list of registries.

    ```ts
    import { exportTreeSchema } from '@schema-engine/registry';

    const schema = exportTreeSchema(nodes, { accepts: ['page'] });
    // { $schema, $defs: { page, section, ... }, anyOf: [{ $ref: '#/$defs/page' }] }
    ```

    - One definition per `$type` under `$defs`. Each child path replaces only its slot, by the union of its `accepts` (every `$type` of the lookup without one): an array slot gets `items`, an object slot becomes the union, and an open slot becomes `{ anyOf: [child, array of children] }`, or an array of children for a `list` path. `required`, `minItems`, `maxItems` and the sibling keys stay.
    - Each schema is read by `options.resolve`, by default its `~standard.jsonSchema`; a schema it cannot read is listed by an open object that holds its `$type` and child paths. Options: `accepts` (the root), `io` (`'input'` by default), `target` and `resolve`.
    - A slot the export cannot reach (behind `allOf`, a `$ref` or a union, nullable, or inside a schema with an `$id` of its own), a `$type` a child path accepts that the lookup lacks, and a definition a schema brings along that takes the name of a `$type` throw a `RegistryError` with the codes `'unreachable-child-path'`, `'unknown-accepted-type'` and `'definition-name-clash'`.
    - A schema written as a document of its own is moved into the document, and its `$defs` and anchors are renamed per owner, so two owners never write the same name. A lifted definition is `<owner>.<name>`, with each `.` and `_` of the owner escaped as `_2e_` and `_5f_`. An anchor is `o<owner>.<name>`, with every character of the owner outside `[A-Za-z0-9-]` escaped the same way (`ui/button` becomes `oui_2f_button`). A name that is still taken throws `'definition-name-clash'` and nothing is overwritten.

    `JSONSchemaTarget` is exported: `'draft-2020-12' | 'draft-07' | 'draft-04' | 'openapi-3.0'`, the Standard JSON Schema names, as a closed set. Each API throws for a target it does not write before it converts a schema: `exportTreeSchema` writes `'draft-2020-12'` (the default) and `'draft-07'`, and any other value, a misspelling or `'openapi-3.0'` included, throws an `Error` instead of writing a document without `$schema`.

    The new subpath `@schema-engine/registry/json-schema` exports:

    - `assertJSONSchemaTarget(target)`: throws unless a string is a `JSONSchemaTarget`, and narrows it to one. Use it for the `target` of a Standard JSON Schema converter's options, which the Standard type leaves open.
    - `replaceChildSlot(definition, { $type, keys, list? }, union, { target })`: replaces the slot a child path names in a registration's JSON Schema, and only the slot, as `exportTreeSchema` does. An unreachable slot throws `RegistryError` `'unreachable-child-path'`, and a path without keys throws `'invalid-child-paths'`.
    - `createJSONSchemaEmbedder(target, placement)`, with `embed`, `embedDefinition(own, name)` and `finish(written)`: moves schemas written as documents of their own into one document or collection. It throws for a target that is not a `JSONSchemaTarget`.
    - `definitionRef(target, name)` and `definitionsKeyword(target)`: the `$ref` to the definition of a name (`#/$defs/<name>` for `'draft-2020-12'`, `#/definitions/<name>` for any other target) and the keyword it sits under. A name such as `element:tab` or `user@host` stays as written in the reference.
    - `idKeyword(target)` (`'id'` for `'draft-04'`, `'$id'` otherwise) and `startsResource(schema, target)`: whether a schema sets its identifier to something other than a fragment, which makes it a resource of its own.
    - `readStandardJSONSchema(schema)`: the Standard JSON Schema converter of a schema, for a `resolve` that falls back to it.

    ```ts
    import { assertJSONSchemaTarget, definitionRef, replaceChildSlot } from '@schema-engine/registry/json-schema';

    assertJSONSchemaTarget(options.target); // throws for 'draft-7'; narrows to JSONSchemaTarget
    replaceChildSlot(
    	definition,
    	{ $type: 'group', keys: ['elements'], list: true },
    	{ anyOf: [{ $ref: definitionRef('draft-2020-12', 'input') }] },
    	{ target: 'draft-2020-12' },
    );
    ```

- [#446](https://github.com/schema-engine/schema-engine/pull/446) [`80e9cab`](https://github.com/schema-engine/schema-engine/commit/80e9cab742178fddd421b754a4f368b5ce4b7f26) Thanks [@andeeplus](https://github.com/andeeplus)! - `BaseRegistry` is replaced by `createMutableRegistry`. Build a registry that takes registrations at runtime with `createMutableRegistry<PluginRegistration>('Plugin')` instead of a `BaseRegistry` subclass. It returns a `MutableRegistry`: the read side of a `createRegistry` result (`get`, `has`, `all`, `keys`, `size`, `kind`) plus `register` and `clear`, so it goes wherever a registry is read: `safeParseNode`, `safeParseTree` and `exportTreeSchema` take either kind.

    - `getAll()` is `all()` and `getAllKeys()` is `keys()`. Both return frozen arrays in first-registration order, the same array until the next `register` or `clear`, so copy one before sorting it.
    - `registryName` is the `kind` argument, and `get` and `has` take a `string`. The `TKey` type parameter is gone: a registration's `$type` is its key.
    - `register` checks a registration as `createRegistry` does and throws a `RegistryError` (`'invalid-schema'`, `'invalid-child-paths'`, `'duplicate-child-path'`, `'nested-child-path'`); the registry is unchanged when it throws. In the types, a child path the schema does not declare is a `childPathNotInSchema` error, as for `createRegistry`.
    - A repeated `$type` replaces the earlier registration and keeps its position, or throws `'duplicate-type'` with `createMutableRegistry('Plugin', { duplicates: 'error' })`. The registry logs nothing, where `BaseRegistry` warned about an override: call `has` before `register` to warn. `@ecopages/logger` is no longer a dependency of the package.
    - `get` returns a frozen copy of the registration.
    - The key is always `$type`. A subclass that overrode `getItemKey` or `getItemName`, or read the protected `items`, has no replacement, and one that added methods wraps the registry instead.

    ```ts
    // before
    class Plugins extends BaseRegistry<string, PluginRegistration> {
    	get registryName() {
    		return 'Plugin';
    	}
    }
    const plugins = new Plugins();
    plugins.getAll();
    plugins.getAllKeys();
    // after
    const plugins = createMutableRegistry<PluginRegistration>('Plugin');
    plugins.all();
    plugins.keys();
    ```

    `createRegistry` and `createMutableRegistry` take a `hint` option, exposed as the optional `hint` of a registry: the sentence that ends the message of an unregistered `$type`, such as where to register it. A registry of either kind is a `NodeLookup` (what `safeParseNode` and `safeParseTree` take, which gains the optional `kind` beside `hint`) and an `ExportLookup` (what `exportTreeSchema` takes).

- [#450](https://github.com/schema-engine/schema-engine/pull/450) [`7e86306`](https://github.com/schema-engine/schema-engine/commit/7e86306754c0e1689205c33cafba9fdc07d37aff) Thanks [@andeeplus](https://github.com/andeeplus)! - `safeParseTree` returns the nodes that parsed when a document has issues. The failure result has `tree`, a `PartialNode`, when the root's own schema passed. It holds every node whose own schema passed, with `output`, its schema output, and `children`, the children that parsed, in document order. A partial node has no `data`: the parsed document exists only when there are no issues. Read a node's children from `children`, never from a slot of `output`, which holds what the document had there. Use it to run your own checks on what parsed, so one call reports every issue.

    ```ts
    import { safeParseTree } from '@schema-engine/registry';

    const parsed = safeParseTree(registry, document, { accepts: ['page'] });
    if (!parsed.success) {
    	parsed.issues; // every issue
    	parsed.tree?.output; // the root's own schema output, when the root parsed
    	parsed.tree?.children; // [{ keys: ['sections'], nodes: [/* children that parsed */] }]
    }
    ```

- [#442](https://github.com/schema-engine/schema-engine/pull/442) [`56381d9`](https://github.com/schema-engine/schema-engine/commit/56381d9d82a9b50a6ac5d9723354a82984de8609) Thanks [@andeeplus](https://github.com/andeeplus)! - A child path says which `$type`s it accepts and whether its slot is a list, and `safeParseTree` returns the parsed document. This breaks the `childPaths`, `safeParseNode` and `safeParseTree` APIs of 0.5:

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

### Patch Changes

- [#455](https://github.com/schema-engine/schema-engine/pull/455) [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077) Thanks [@andeeplus](https://github.com/andeeplus)! - The published packages resolve under `node16` and `nodenext` module resolution, and declare what they are.

    - The declaration files write their relative imports with an extension (`./types.js`), so a consumer on `node16` or `nodenext` finds the exports of `@schema-engine/actions`, `forms`, `forms-react`, `layout` and `forms-radiant`, where the entry resolved to no exports. `@schema-engine/forms-radiant` no longer writes `export * from './recipes/index.d.ts'`, which was an error (TS2846) for a project with `skipLibCheck: false`.
    - Upgrade every Schema Engine package you use to 0.6 together: the six share one version, and a 0.6 package does not work with a 0.5 one.
    - `@schema-engine/actions` has an `exports` map (`.` and `./package.json`) with only the `import` condition, as the other packages had in 0.5, so `require('@schema-engine/actions')` throws `ERR_PACKAGE_PATH_NOT_EXPORTED`. The packages are ESM: from CommonJS, load them with `import()`. `@schema-engine/registry` exports `./package.json`.
    - No package declares an `engines` field. 0.5 declared `node: ^24.22.0 || >=26.0.0`.
    - `@schema-engine/forms-radiant` no longer lists `@schema-engine/actions` as a dependency, which nothing imported.

## 0.5.2

### Patch Changes

- [#427](https://github.com/schema-engine/schema-engine/pull/427) [`67e2556`](https://github.com/schema-engine/schema-engine/commit/67e25562959cc0242a56a59ec8d982f6e21fc93b) Thanks [@andeeplus](https://github.com/andeeplus)! - Add `bindRegistry(contracts, bindings)`, which builds a renderer's registry from one registry of contracts (the `$type`, schema and metadata) and one binding per `$type` (a `render` function, a tag name: renderer-only data). It is built with `createRegistry`, so the result is frozen, keeps the contracts' order, checks every schema again and shares each `schema` with the other renderers by identity. For contracts typed by literal `$type`, a missing binding, a binding for a `$type` no contract has and a binding that sets a key of its contract are compile errors, and `get('card')` returns that registration without `undefined`; for contracts typed only as `BaseRegistration` the build throws naming the kind and the `$type` (`Widget 'badge' has no binding.`, `Widget binding 'crad' names no registration.`, `Widget 'card' binding sets 'schema', which the contract defines.`). `RegistryBindings`, `BoundRegistration` and `BoundRegistry` are exported; `RegistryBindings<typeof contracts, ReactBinding>` with `satisfies` fixes the binding shape of a renderer.

- [#427](https://github.com/schema-engine/schema-engine/pull/427) [`bdff897`](https://github.com/schema-engine/schema-engine/commit/bdff897952056ea0a4033e014692f5afc78c96d0) Thanks [@andeeplus](https://github.com/andeeplus)! - Add a third argument to `createRegistry(kind, registrations, options?)`: `{ duplicates: 'override' | 'error' }`. `'override'` is the default and the behaviour until now (a later registration of a `$type` replaces the earlier one). `'error'` throws `<kind> '<$type>' is registered twice.` when a `$type` repeats, before any schema is checked, for a catalog where a repeat is always a mistake. `CreateRegistryOptions` is exported.

- [#427](https://github.com/schema-engine/schema-engine/pull/427) [`40a3d6f`](https://github.com/schema-engine/schema-engine/commit/40a3d6f8f111ebcd00cad0e72d056d5aa3710488) Thanks [@andeeplus](https://github.com/andeeplus)! - Add `safeParseTree(registry, root, path?)`, which checks a whole document of `$type` nodes in one call. A registration says where its children are with the new optional `childPaths`, a list of key paths into the node: `childPaths: [['blocks'], ['engine', 'controls']]` means children at `node.blocks` and at `node.engine.controls`, each one node or an array of nodes. Every node goes through `safeParseNode` with its full path, so every issue is at the position it has in the document (`formatIssuePath` writes it), a node whose schema fails is not walked further but its siblings still are, a value at a child path that is no node is `Expected a node or a list of nodes.` at that path, and a node that contains itself is `A node cannot contain itself.` instead of a stack overflow. It returns `{ success: true, tree }` or `{ success: false, issues }` with all of them and no tree; a `tree` node is `{ $type, registration, data, path, children }` with `data` typed by the registration's schema output, narrowed by `$type`, and `children` keyed by the child path joined with dots. `ParsedNode` and `SafeParseTreeResult` are exported.

    `createRegistry` checks `childPaths` when it builds and throws naming the kind and the `$type` for a path that is not a non-empty list of non-empty keys , for a path declared twice, or for a path that runs through another (`[['engine'], ['engine', 'controls']]`, which would reach inside the `engine` child). `safeParseNode` is unchanged.

- [#427](https://github.com/schema-engine/schema-engine/pull/427) [`a719ba4`](https://github.com/schema-engine/schema-engine/commit/a719ba4e773cd3223bb7e4e6723e82a1006d1874) Thanks [@andeeplus](https://github.com/andeeplus)! - Type the success of `safeParseNode` by the registry's registrations. `SafeParseNodeResult` now has one success member per registration, with `data` typed as that registration's schema output (`StandardSchemaV1.InferOutput`), so a registry typed by its registrations gives `data` its real type with no cast. A registry typed as `ReadOnlyRegistry<BaseRegistration>` still gives `unknown`.

    The success also carries `$type`, the node's `$type`, because TypeScript narrows a union only by a property of the union itself: `if (parsed.success && parsed.$type === 'card')` narrows `parsed.registration` and `parsed.data` to the `card` registration, while `parsed.registration.$type === 'card'` does not narrow `parsed.data`.

    `createRegistry` now declares its type parameter `const`, so an inline list keeps the literal `$type` of each registration (`$type: 'card'`, not `string`) without `as const`.

    An existing `data as X` cast to a type unrelated to the schema output of a typed registry can now be a compile error; the cast was wrong before.

- [#415](https://github.com/schema-engine/schema-engine/pull/415) [`e1813af`](https://github.com/schema-engine/schema-engine/commit/e1813af3efa2c20e93f3a790651dc29a5115d2d0) Thanks [@andeeplus](https://github.com/andeeplus)! - Add `safeParseNode(registry, node, path?)`, which checks one node against the registration its `$type` names without throwing. `registry` is anything whose `get(key)` returns a registration with a `schema`. It returns `{ success: true, registration, data }` or `{ success: false, issues }`, and every issue's `path` starts with the `path` you pass, so a walk over a tree reports each issue by its position in the document. A node that is not an object is `Expected an object with a string $type.` at `path`; an object without a string `$type` is `Expected a string $type.` and a `$type` no registration answers is `No registration for $type '<type>'.` followed by a space and the lookup's optional `hint`, a string such as `Register it with defineBadge.`, both at `[...path, '$type']`. `unregisteredTypeMessage(type, hint?)` writes that message, for a caller that has to throw for the same case.

    Add `standardSchema(validate)`, which builds a Standard Schema from a function that returns `{ value }` or `{ issues }`, for a registration whose check is not a schema library's.

    Add `formatIssuePath(path, source?)`, which writes the `path` of an issue as text: keys joined by dots, indexes in brackets (`children[1].label`), and the empty string for a missing or empty path. A segment may be a key or a Standard Schema `{ key }` object. Given the document as `source`, an array item with a string `id` is followed by it: `children[1] (hero).label`.

- [#429](https://github.com/schema-engine/schema-engine/pull/429) [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75) Thanks [@andeeplus](https://github.com/andeeplus)! - `standardSchema` takes a second type parameter for the input the schema accepts, `standardSchema<TOutput, TInput = unknown>(validate)`, so a hand-written Standard Schema can state its authoring type. It only types the schema: `validate` still receives `unknown`, and every existing `standardSchema<TOutput>` call is unchanged.

## 0.5.1

### Patch Changes

- [#396](https://github.com/schema-engine/schema-engine/pull/396) [`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39) Thanks [@andeeplus](https://github.com/andeeplus)! - Drop the `typescript` peer dependency. JavaScript projects no longer install TypeScript with Schema Engine, and TypeScript 6 and later no longer warn.
