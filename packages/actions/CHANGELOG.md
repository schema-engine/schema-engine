# @schema-engine/actions

## 0.12.1

### Patch Changes

- Updated dependencies []:
    - @schema-engine/registry@0.12.1

## 0.12.0

### Patch Changes

- Updated dependencies []:
    - @schema-engine/registry@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [[`93d89e3`](https://github.com/schema-engine/schema-engine/commit/93d89e311e284a2c1c69929f63ad9890f867823c)]:
    - @schema-engine/registry@0.11.0

## 0.10.0

### Patch Changes

- `debounceDelay(debounce, firstAt, now)` is exported: how long a debounced run waits for quiet, capped by `maxWait` from the first change of a burst. ([#713](https://github.com/schema-engine/schema-engine/pull/713))
- An app that does not import `debounceSchema` no longer bundles it. The package is now published unminified, which your bundler minifies with the rest. ([#709](https://github.com/schema-engine/schema-engine/pull/709))
- Updated dependencies [[`a4fa07f`](https://github.com/schema-engine/schema-engine/commit/a4fa07fbe64155a33d526d0e6038c16e2c9ad29e), [`b6cd20d`](https://github.com/schema-engine/schema-engine/commit/b6cd20d6359d84d0d03a8b92a7d2247fa93da201), [`76160ac`](https://github.com/schema-engine/schema-engine/commit/76160ac80e7282bd373e21225f9e44cb420d9211)]:
    - @schema-engine/registry@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies []:
    - @schema-engine/registry@0.9.1

## 0.9.0

### Minor Changes

- `parseActions` refuses an `id` that another entry of the same list already has, a group member counting in the list around it, with a `registry/duplicate-identity` issue at the later entry's `id`; `ActionDispatcher.dispatch` rejects an assembled sequence with a repeated `id` before any handler starts. `parseActions` also takes `path` and `used` options, and `actionIdentities` is exported. Before, `[{ "id": "save", ... }, { "id": "save", ... }]` parsed and its results could not be told apart by `actionId`; now rename one of them, `{ "id": "save-draft", ... }`. ([#650](https://github.com/schema-engine/schema-engine/pull/650))

### Patch Changes

- Updated dependencies [[`0fd4073`](https://github.com/schema-engine/schema-engine/commit/0fd40739d98dab477e98e27deda09e7eba906c87), [`33e8721`](https://github.com/schema-engine/schema-engine/commit/33e8721abf43bbbd0080509236801a7732355b5b), [`7f6b72e`](https://github.com/schema-engine/schema-engine/commit/7f6b72e978ef344049086f203b80c982c764cc5f)]:
    - @schema-engine/registry@0.9.0

## 0.8.1

### Patch Changes

- The packages no longer ship `CHANGELOG.md`; each README links the changelog on GitHub. ([#636](https://github.com/schema-engine/schema-engine/pull/636))
- Updated dependencies [[`2b291b4`](https://github.com/schema-engine/schema-engine/commit/2b291b40aaa2874b84dabcf643bb16b28fde13c2)]:
    - @schema-engine/registry@0.8.1

## 0.8.0

### Breaking changes

- Runs of one entry wait for each other; start a dispatch to your own lane with `void` ([#503](https://github.com/schema-engine/schema-engine/pull/503)).
- `triggers` are items, and `ActionDispatchResult['status']` gains `'skipped'` ([#503](https://github.com/schema-engine/schema-engine/pull/503), [#525](https://github.com/schema-engine/schema-engine/pull/525)).

### Changes

- Trigger `debounce`, `isAbortError` and `mergeContext` ([#503](https://github.com/schema-engine/schema-engine/pull/503), [#525](https://github.com/schema-engine/schema-engine/pull/525)).

## 0.7.0

### Minor Changes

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

- Updated dependencies [[`15c9959`](https://github.com/schema-engine/schema-engine/commit/15c9959004cabae87d258d51373b27ccc3ef949b), [`b150e0a`](https://github.com/schema-engine/schema-engine/commit/b150e0ae706144a37ebac89d793c18b55d4457fa), [`17b345b`](https://github.com/schema-engine/schema-engine/commit/17b345b559964b684f6404b5fb462abd38e7be0e), [`cd58d28`](https://github.com/schema-engine/schema-engine/commit/cd58d28fbe9bc768243a1ebef9f1a1a56318304e), [`d93d30e`](https://github.com/schema-engine/schema-engine/commit/d93d30e8a816249d526f875875277cfbccd7e333)]:
    - @schema-engine/registry@0.7.0

## 0.6.0

### Minor Changes

- [#446](https://github.com/schema-engine/schema-engine/pull/446) [`80e9cab`](https://github.com/schema-engine/schema-engine/commit/80e9cab742178fddd421b754a4f368b5ce4b7f26) Thanks [@andeeplus](https://github.com/andeeplus)! - Actions read a registry from `@schema-engine/registry`. `ActionRegistry` is removed: build the registry with `createRegistry('Action', [...])`, or `createMutableRegistry<AnyActionRegistration<Context, Trigger>>('Action')` for actions that register at runtime, both from `@schema-engine/registry` (list it in your dependencies, since you import it now). `AnyActionRegistration` is exported by this package.

    - `ActionRegistryProvider` and `ActionSchemaLookup` are removed. `parseActions` and `ActionDispatcher` take any lookup with `get($type)` (a `NodeLookup`): a registry of either kind, or `{ get }` over a store of your own. `getAction(type)` is `get(type)` and `getActionTypes()` is `keys()`, which returns a frozen array where `getActionTypes()` returned a copy: copy it before sorting (`[...registry.keys()].sort()`). A `FormEngine` is no longer a lookup: pass `engine.actions`, which `@schema-engine/forms` exposes.
    - The hint of an unregistered `$type` moves from `parseActions(registry, input, { hint })` to the lookup: `parseActions({ get, hint }, input)`, or the `hint` option of `createRegistry`. `ParseActionsOptions` keeps only `triggers`.
    - `ActionDispatcher` infers the context and trigger types from the registrations, which fix them through `defineAction<Context, Trigger>()`, so `new ActionDispatcher<Context, Trigger>(registry)` is `new ActionDispatcher(registry)`. A `dispatch` with another context or trigger is still a type error.
    - An action registered inline is wrapped in `defineAction<Context, Trigger>()(...)`. In 0.5, `new ActionRegistry<Context, Trigger>([{ $type, schema, metadata, execute: (ctx) => ... }])` typed the inline registration from the class parameters. `createRegistry('Action', [{ ... }])` has no such parameters, so an inline `execute` does not compile: write `createRegistry('Action', [defineAction<Context, Trigger>()({ ... })])`, or call `defineAction<Context, Trigger>()` once and use it for each action.
    - `parseActions` types its issues as the registry's `RegistryIssue`. An unregistered `$type`, a node that is not an object and a node without a `$type` have the codes `registry/unregistered-type`, `registry/not-an-object` and `registry/missing-type`. Messages and paths are unchanged, and an issue `parseActions` finds itself (`id`, `enabled`, `triggers`, an empty group) still has no code.
    - The log of an action with no registration names the action `id` and the registry's `kind`, and no longer lists the registered types.

    ```ts
    // before
    import { ActionDispatcher, ActionRegistry, parseActions } from '@schema-engine/actions';

    const registry = new ActionRegistry<Context, Trigger>([
    	{ $type: 'log', schema, metadata, execute: (ctx) => ({ success: true }) },
    	notify,
    ]);
    const parsed = parseActions(registry, input, { hint: 'Register it in plugins.ts.' });
    const dispatcher = new ActionDispatcher<Context, Trigger>(registry);

    class Store implements ActionRegistryProvider<Context, Trigger> {
    	getAction(type: string) {
    		/* ... */
    	}
    	getActionTypes() {
    		/* ... */
    	}
    }
    // after
    import { createRegistry } from '@schema-engine/registry';
    import { ActionDispatcher, defineAction, parseActions } from '@schema-engine/actions';

    const defineLog = defineAction<Context, Trigger>();
    const registry = createRegistry('Action', [
    	defineLog({ $type: 'log', schema, metadata, execute: (ctx) => ({ success: true }) }),
    	notify,
    ]);
    const parsed = parseActions(registry, input);
    const dispatcher = new ActionDispatcher(registry);

    // A store of your own, with a domain hint
    parseActions({ get: (type) => store.find(type), hint: 'Register it in plugins.ts.' }, input);
    ```

### Patch Changes

- [#459](https://github.com/schema-engine/schema-engine/pull/459) [`736ca5c`](https://github.com/schema-engine/schema-engine/commit/736ca5c807abc57d1dc362fa0997dbd306bb49f2) Thanks [@andeeplus](https://github.com/andeeplus)! - Diagnostics are plain tagged `console` messages, and `@ecopages/logger` is no longer a dependency. They no longer include submitted values, saved drafts, analytics event data, an action's returned data or a thrown value that is not an `Error`. The debug messages, which nothing could turn on, are removed.

- [#455](https://github.com/schema-engine/schema-engine/pull/455) [`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077) Thanks [@andeeplus](https://github.com/andeeplus)! - The published packages resolve under `node16` and `nodenext` module resolution, and declare what they are.

    - The declaration files write their relative imports with an extension (`./types.js`), so a consumer on `node16` or `nodenext` finds the exports of `@schema-engine/actions`, `forms`, `forms-react`, `layout` and `forms-radiant`, where the entry resolved to no exports. `@schema-engine/forms-radiant` no longer writes `export * from './recipes/index.d.ts'`, which was an error (TS2846) for a project with `skipLibCheck: false`.
    - Upgrade every Schema Engine package you use to 0.6 together: the six share one version, and a 0.6 package does not work with a 0.5 one.
    - `@schema-engine/actions` has an `exports` map (`.` and `./package.json`) with only the `import` condition, as the other packages had in 0.5, so `require('@schema-engine/actions')` throws `ERR_PACKAGE_PATH_NOT_EXPORTED`. The packages are ESM: from CommonJS, load them with `import()`. `@schema-engine/registry` exports `./package.json`.
    - No package declares an `engines` field. 0.5 declared `node: ^24.22.0 || >=26.0.0`.
    - `@schema-engine/forms-radiant` no longer lists `@schema-engine/actions` as a dependency, which nothing imported.

- Updated dependencies [[`b3302bf`](https://github.com/schema-engine/schema-engine/commit/b3302bff07ae32a812aae17b1ffa4a67a81ed077), [`5addcce`](https://github.com/schema-engine/schema-engine/commit/5addcceecabfc0d94580435217ce13fc566a3410), [`612d332`](https://github.com/schema-engine/schema-engine/commit/612d33213af7d9a1d2a71ebf7ccddf8279c492c7), [`80e9cab`](https://github.com/schema-engine/schema-engine/commit/80e9cab742178fddd421b754a4f368b5ce4b7f26), [`7e86306`](https://github.com/schema-engine/schema-engine/commit/7e86306754c0e1689205c33cafba9fdc07d37aff), [`56381d9`](https://github.com/schema-engine/schema-engine/commit/56381d9d82a9b50a6ac5d9723354a82984de8609)]:
    - @schema-engine/registry@0.6.0

## 0.5.2

### Patch Changes

- [#415](https://github.com/schema-engine/schema-engine/pull/415) [`02f21c9`](https://github.com/schema-engine/schema-engine/commit/02f21c9ddc51e0b1d7712854707580f5b4e895d0) Thanks [@andeeplus](https://github.com/andeeplus)! - `parseActions` checks each entry with `safeParseNode` from `@schema-engine/registry`, so a workflow entry reports the same issues, at the same places, as any other node:

    - An unregistered `$type` is `No registration for $type '<type>'. Register it in the action registry.` at `$type` (it was `Unknown action type '<type>'. Register it in the action registry.`).
    - An entry that is an object without a string `$type` is `Expected a string $type.` at `$type` (it was `Invalid action configuration: missing $type.`).
    - An entry that is not an object, such as `null` or a string, is `Expected an object with a string $type.` at the entry itself, for example `[1]` (it was at `[1, '$type']`).

    `parseActions` takes `options.hint`, a string that replaces `Register it in the action registry.` at the end of that message, for a domain that registers actions through its own entry point.

    The other issues, their paths and the parsed result are unchanged.

- Updated dependencies [[`67e2556`](https://github.com/schema-engine/schema-engine/commit/67e25562959cc0242a56a59ec8d982f6e21fc93b), [`bdff897`](https://github.com/schema-engine/schema-engine/commit/bdff897952056ea0a4033e014692f5afc78c96d0), [`40a3d6f`](https://github.com/schema-engine/schema-engine/commit/40a3d6f8f111ebcd00cad0e72d056d5aa3710488), [`a719ba4`](https://github.com/schema-engine/schema-engine/commit/a719ba4e773cd3223bb7e4e6723e82a1006d1874), [`e1813af`](https://github.com/schema-engine/schema-engine/commit/e1813af3efa2c20e93f3a790651dc29a5115d2d0), [`46a3f34`](https://github.com/schema-engine/schema-engine/commit/46a3f34fc66d99468d776c98e0352274c41bed75)]:
    - @schema-engine/registry@0.5.2

## 0.5.1

### Patch Changes

- [#396](https://github.com/schema-engine/schema-engine/pull/396) [`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39) Thanks [@andeeplus](https://github.com/andeeplus)! - Drop the `typescript` peer dependency. JavaScript projects no longer install TypeScript with Schema Engine, and TypeScript 6 and later no longer warn.
- Updated dependencies [[`2b4943d`](https://github.com/schema-engine/schema-engine/commit/2b4943d205b8202767819ce98c1cd575ddc45b39)]:
    - @schema-engine/registry@0.5.1
