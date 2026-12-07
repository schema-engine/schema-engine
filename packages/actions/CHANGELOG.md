# @schema-engine/actions

## 0.8.0

### Minor Changes

- [#503](https://github.com/schema-engine/schema-engine/pull/503) [`22f9e32`](https://github.com/schema-engine/schema-engine/commit/22f9e32ace4809bc472167a56ffc78cbd182ce4d) Thanks [@andeeplus](https://github.com/andeeplus)! - New `isAbortError(error)`: whether an error is an `AbortError`, read by `name` and never by `instanceof Error`, so one made in another realm (an iframe) counts. The dispatcher uses it to report an action that throws one after its signal aborted as `cancelled`; an action that catches its own errors calls it to rethrow that one.

- [#503](https://github.com/schema-engine/schema-engine/pull/503) [`82c66fb`](https://github.com/schema-engine/schema-engine/commit/82c66fb181451921308d9a049e3e7a4073aa416e) Thanks [@andeeplus](https://github.com/andeeplus)! - The dispatcher runs each parsed entry in a serial lane, and a trigger item can `debounce`. Runs of one entry in one lane never overlap and none is dropped, so an older asynchronous run cannot finish after a newer one. A trigger item with `debounce` (a number of milliseconds, or `{ wait, maxWait }`, each from 0 to 2147483647 with `maxWait` not below `wait`, which `debounceSchema` checks) keeps only its newest pending run in the lane, aborts the run of the same item that is in flight when it fires, and starts after that run settled. The run is detached from the dispatch: its result goes to the new `onResults` option of the dispatcher, and a debounced item inside a group is a `parseActions` issue.

    `dispatch` also takes `lane` (a key that splits an entry's lane) and `accept(item)` (a predicate that runs before any wait starts: `true` runs the item, `false` refuses it, and `'supersede'` runs nothing but ends the item's pending or queued debounced run in the lane, as a newer run would), and `hasMatching` takes the same `accept`. `ActionDispatcher` gains `flush()` and `cancel()`. `flush()` starts the pending debounced runs now and frees them, and the debounced runs that already fired, queued or in flight, from the signal of the dispatch that armed them, so that signal's abort does not cut it off; `cancel()` still does. A dispatcher that is shared across runs now holds state, so call `cancel()` when its owner ends.

    Breaking: runs of one entry in one lane wait for each other, where they used to overlap. An action that awaits a dispatch reaching its own entry in the same lane waits forever: start that dispatch with `void`, or give it another `lane`.

    Before:

    ```ts
    const dispatcher = new ActionDispatcher(registry);
    // two dispatches of one entry overlapped, and could settle in any order
    void dispatcher.dispatch({ actions, trigger: 'change', context });
    void dispatcher.dispatch({ actions, trigger: 'change', context });
    ```

    After:

    ```ts
    const dispatcher = new ActionDispatcher(registry, { onResults: (results, trigger) => report(results, trigger) });
    // the second run starts after the first settled; with `debounce` on the trigger item only the newest runs
    void dispatcher.dispatch({ actions, trigger: 'change', context });
    void dispatcher.dispatch({ actions, trigger: 'change', context });
    await dispatcher.flush(); // start the pending debounced runs now; resolves when they settled
    dispatcher.cancel(); // when the owner ends
    ```

- [#525](https://github.com/schema-engine/schema-engine/pull/525) [`166feb8`](https://github.com/schema-engine/schema-engine/commit/166feb893cbc8b2b96fd1a2dca022df03c5da0b7) Thanks [@andeeplus](https://github.com/andeeplus)! - `ActionDispatcher` takes `mergeContext(replaced, next)`, which combines the context of a debounced run replaced before it finished with the context of the run that replaces it. Without it a debounced item keeps only the newest dispatch's context, so what the runs before it carried is lost; with `mergeContext` a domain can add them up. One rule: a run still waiting, a run that fired and is queued behind an earlier run of its lane, and a run in flight that a newer run aborts pass their context on. A run that finished, and one that a `cancel()` aborted, pass nothing on, and the next run starts with its own context.

    ```ts
    const options: ActionDispatcherOptions<Context, 'save'> = {
    	onResults,
    	mergeContext: (replaced, next) => ({ ...next, paths: [...replaced.paths, ...next.paths] }),
    };
    ```

- [#525](https://github.com/schema-engine/schema-engine/pull/525) [`0fc35d3`](https://github.com/schema-engine/schema-engine/commit/0fc35d3c20847d270244dd8a5ee01ef3ce05a1da) Thanks [@andeeplus](https://github.com/andeeplus)! - `dispatch` reports an action that the `signal` passed to it aborted before it started, with the new status `skipped`: a stand-in result (`success: false`, `shouldContinue: true`, `cancellationRequested: true`) with the action's `actionId`, `sequenceIndex` and `groupIndex`, whose handler never ran. It covers the entries after the one in flight when the abort came, and a group member still waiting for its lane. Before, those actions had no result, so a caller could not tell an abort that cut a dispatch short from a dispatch that had run everything.

    A caller that must run again what an abort cut off runs the `cancelled` results (a handler that threw an `AbortError` after the abort) and the `skipped` ones, and nothing else: a handler that returned is `succeeded` or `failed` whatever `cancellationRequested` says, so it has run. A dispatch whose signal is already aborted when it is called still resolves to `[]` and asks no `accept`, and an entry that a `shouldContinue: false` stopped still has no result.

    ```ts
    // Before: [a, b, c] aborted while a ran resolved to [a]
    const results = await dispatcher.dispatch({ actions, trigger: 'save', context, signal });
    // After: a ran, b and c did not start
    // [{ actionId: 'a', status: 'succeeded' }, { actionId: 'b', status: 'skipped' }, { actionId: 'c', status: 'skipped' }]
    const again = results.filter(({ status }) => status === 'skipped' || status === 'cancelled');
    ```

    Breaking: `ActionDispatchResult['status']` gains `'skipped'`, so a `switch` over it needs a case for it, and a consumer that reads `results.every(({ success }) => success)` after aborting a dispatch now sees the skipped actions as unsuccessful: leave them out first when they do not count.

- [#503](https://github.com/schema-engine/schema-engine/pull/503) [`238fc58`](https://github.com/schema-engine/schema-engine/commit/238fc58b637e9e535bf8c9c3f90f3def12865f45) Thanks [@andeeplus](https://github.com/andeeplus)! - A trigger item is a name or an object `{ trigger, ...options }`, so the options that say when an entry runs have a home. `parseActions` returns every item as an object, and `ParseActionsOptions.triggers` is now a record from trigger name to the Standard Schema of its options (or `null` for a trigger without options) instead of a list of names. An option the trigger's schema does not keep is an issue at that option (`[0, 'triggers', 1, 'debounce']`), and a second item for the same trigger in one entry is an issue at the second item (`['save', 'save']` parsed before). A registration's `defaultTriggers` take the same items. When an entry has no `triggers`, they are checked against the same schemas and become the `triggers` of the parsed entry, with each schema's option defaults and transforms applied (`[]` when the registration has none), so a parsed entry always carries its trigger items and the dispatcher matches only those. `ParsedAction` now requires `triggers`.

    Breaking: `ParseActionsOptions.triggers` takes a record instead of a list of names, and code that reads the `triggers` of a parsed entry reads items, not names. `ActionConfigBase['triggers']` is now `readonly TriggerItem[]`; what an author writes is the new `ActionConfigInput`, with `TriggerInput` items. `ActionMetadata['defaultTriggers']` holds `TriggerInput`s.

    Before:

    ```ts
    parseActions(registry, input, { triggers: ['save', 'submit'] });

    const config: ActionConfigBase = { id: 'a', $type: 'notify', triggers: ['save'] };
    action.triggers?.includes('save');
    ```

    After:

    ```ts
    parseActions(registry, input, { triggers: { save: null, submit: null } });

    const config: ActionConfigInput = { id: 'a', $type: 'notify', triggers: ['save'] };
    action.triggers?.some((item) => item.trigger === 'save'); // a parsed entry holds items
    // ParsedAction: action.triggers.some((item) => item.trigger === 'save'), never undefined
    ```

### Patch Changes

- [#546](https://github.com/schema-engine/schema-engine/pull/546) [`74aee89`](https://github.com/schema-engine/schema-engine/commit/74aee89281b728916075ccb68195ca53b51a92a6) Thanks [@andeeplus](https://github.com/andeeplus)! - The dispatcher logs `Action <id> failed` only for a `failed` result. A `cancelled` run (a group member a sibling's stop aborted, a run the `signal` of its dispatch aborted, a debounced run a newer run of the same item superseded, or one `cancel()` aborted) is not a failure and logs nothing, so typing in a form with a debounced `auto_save` no longer prints a warning for each superseded save.

- [#624](https://github.com/schema-engine/schema-engine/pull/624) [`54a861c`](https://github.com/schema-engine/schema-engine/commit/54a861c0acd4ab018bd7274eab5ae2971b488d1f) Thanks [@andeeplus](https://github.com/andeeplus)! - A debounced run now looks its handler up when it starts, as the dispatcher documents. Before, it kept the registration it had when it was dispatched: a registration replaced or removed during the wait still ran, and an entry whose type an earlier action of the same sequence registered ran at once, without its `debounce`. A registration removed during the wait is now reported to `onResults` as `No handler registered for action type: <type>`.

- [#559](https://github.com/schema-engine/schema-engine/pull/559) [`530a48b`](https://github.com/schema-engine/schema-engine/commit/530a48b7c2ec9147adc330f900637f70d0be898d) Thanks [@andeeplus](https://github.com/andeeplus)! - An own `__proto__` key in a JSON config (as `JSON.parse` gives it) now stays a key wherever the config is copied, and never becomes the prototype of the copy. Before, `validateForm` turned such a key in a `defaultValue` into the prototype of the normalized default, so the default was refused and the form started without it. The same could happen to an action entry, whose own schema then read fields from that prototype, to a recipe view merged over its slot defaults, and to a JSON Schema the registry rewrites. The key itself is still never a value of the form: a path segment of `__proto__` is reserved.

- [#630](https://github.com/schema-engine/schema-engine/pull/630) [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00) Thanks [@andeeplus](https://github.com/andeeplus)! - Every package ships its `CHANGELOG.md`, so the breaking changes of a version can be read in `node_modules` and on the npm page.
- Updated dependencies [[`530a48b`](https://github.com/schema-engine/schema-engine/commit/530a48b7c2ec9147adc330f900637f70d0be898d), [`81ebbce`](https://github.com/schema-engine/schema-engine/commit/81ebbcec4ca65f17e08f76e444cc087d40053c00), [`591cf88`](https://github.com/schema-engine/schema-engine/commit/591cf8810d7d901d487b17a6d8c60a0e67a15c80)]:
    - @schema-engine/registry@0.8.0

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
