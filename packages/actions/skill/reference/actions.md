# @schema-engine/actions

The domain-agnostic action package: a registration, `parseActions` and a dispatcher that runs a sequence for a trigger. A form uses it through its runtime (`forms-actions.md`). The terms are defined in the router (`SKILL.md`).

## The flow

Serialized actions are checked, then dispatched: `parseActions(registry, input)`, then `dispatcher.dispatch({ actions: parsed.data, trigger, context })`. `dispatch` takes only what `parseActions` returned, as a type, so dispatching an unchecked action does not type-check. `defineAction<Context, Trigger>()` fixes the context and the trigger of a domain once, so each registration states only its config.

```ts title="actions/dispatch.ts"
import * as z from 'zod/mini';
import { createRegistry } from '@schema-engine/registry';
import { ActionDispatcher, defineAction, parseActions, type ActionConfigBase } from '@schema-engine/actions';

type Trigger = 'save';

interface Context {
	readonly sent: string[];
}

interface NotifyConfig extends ActionConfigBase<'notify'> {
	channel: string;
}

const defineNotify = defineAction<Context, Trigger>();

const notify = defineNotify<NotifyConfig>({
	$type: 'notify',
	schema: z.object({ channel: z.string() }),
	metadata: { name: 'Notify', defaultTriggers: ['save'] },
	execute: async ({ config, sent, signal }) => {
		if (signal.aborted) return { success: false, error: 'Cancelled' };
		sent.push(config.channel);
		return config.channel === 'broken'
			? { success: false, error: 'No such channel', shouldContinue: false }
			: { success: true };
	},
});

export const registry = createRegistry('Action', [notify]);

const dispatcher = new ActionDispatcher(registry);

/** Parses a serialized sequence, then runs it for a trigger; the entry in brackets is a parallel group. */
export async function run(input: unknown, sent: string[]) {
	const parsed = parseActions(registry, input);
	if (!parsed.success) return { issues: parsed.issues };
	return { results: await dispatcher.dispatch({ actions: parsed.data, trigger: 'save', context: { sent } }) };
}
```

## An action

A registration is `{ $type, schema, metadata, execute }`; an instance is `{ $type, id, ...config, enabled?, triggers? }` where `triggers` holds names or `{ trigger, ...options }` items. `schema` describes the action's own arguments: `parseActions` checks `id`, `$type`, `enabled` and `triggers` itself, so a schema never lists them. `metadata.defaultTriggers` says when it runs unless the instance sets its own `triggers`. `execute` receives the base context you pass to `dispatch` plus `config` (the instance), `trigger` and an abort `signal`, and returns `{ success, message?, error?, data?, shouldContinue? }`. The registry is the one of `@schema-engine/registry` (`registry.md`): `createRegistry('Action', [...])` from a list, or `createMutableRegistry<AnyActionRegistration<Context, Trigger>>('Action')` for actions that register at runtime (`AnyActionRegistration` is a registration of any config, so one registry holds actions of several configs). `parseActions` and `ActionDispatcher` take any lookup with `get($type)`, so `{ get, hint }` over a store of your own works too; its `hint` ends the message of an unregistered `$type`. The dispatcher infers its context and trigger types from the registrations. The package exports no registry of its own.

`ActionRegistration`, `ActionHandler` (the `execute` function), `ActionRuntimeContext` (what it receives) and `ActionExecutionResult` (what it returns) type those parts. When a handler throws, the dispatcher turns it into a failed result whose `cause` is the thrown error.

## parseActions

`parseActions(registry, input, options?)` takes `input`, the sequence as it arrived, and `registry`, a registry of either kind or any lookup `{ get($type), hint? }`. `options.triggers` maps each trigger name an entry may use to the Standard Schema of its options, or to `null` for a trigger without options (any name, with no options, without it). An item of `triggers` is a name or an object `{ trigger, ...options }`; every item comes back as an object, and an option the trigger's schema does not keep is an issue at that item. `metadata.defaultTriggers` take the same items: when an entry has no `triggers` they are checked against the same schemas and become the parsed entry's `triggers` (`[]` without defaults), so a parsed entry always carries its triggers and the dispatcher matches only them. The lookup's `hint` replaces `Register it in the action registry.`, the sentence that ends the message of an unregistered `$type`. It returns `{ success: true, data }` or `{ success: false, issues }`. Each entry is validated with the schema of the registration its `$type` names, and `data` holds what the schema returned, so defaults and transforms apply. Every entry is checked, so two bad entries report both. An issue's `path` is the index of the entry, the index inside a group when the entry is one, then the path the schema reported (`[1, 0, 'channel']`); each entry is checked with `safeParseNode` of the registry, so an entry that is not an object is an issue at its own path, and one with no string `$type` or a `$type` no registration answers is an issue at `$type`. An issue the registry creates has a namespaced `code` (`registry/not-an-object`, `registry/missing-type`, `registry/unregistered-type` with `received`), so a caller can branch on it; the issues of the checks `parseActions` makes itself (`id`, `enabled`, `triggers`, an empty group) have none, and an issue from a schema is its library's own.

## Sequences, groups and cancellation

Entries run in order. An inner array is a parallel group: its actions start together and the sequence waits for all of them before the next entry. An action that is disabled, or whose triggers do not include the current one, is skipped. A thrown handler is a failed result and the sequence continues. A result with `success: false` and `shouldContinue: false` stops the sequence; in a group it also aborts the `signal` of the siblings, waits for every started handler to settle, and stops what follows. A handler must observe `signal`: one that ignores it can keep the dispatcher waiting, and cancellation never undoes a remote side effect. `dispatch({ signal })` cancels the whole dispatch from outside. A handler that catches errors itself rethrows an `AbortError` once `signal.aborted` (`isAbortError(error)` checks it by name, so one from another realm counts), and the run is reported as `cancelled`, not failed.

`dispatch({ actions, trigger, context, triggeredBy?, metadata?, signal? })` passes `triggeredBy` on to each handler and merges `metadata` over the context's own `metadata`. It resolves one result per action that ran or was kept from starting by the abort, in configuration order: the handler's result plus `actionId`, `sequenceIndex`, `groupIndex` (inside a group), `status` (`succeeded`, `failed`, `cancelled` or `skipped`) and `cancellationRequested`. A handler that returned is `succeeded` or `failed`, whenever the abort came; `cancelled` is one that threw an `AbortError` after its signal aborted; `skipped` is an action the `signal` of `dispatch` aborted before it started, a stand-in result with `success: false`, so a caller that must run again what an abort cut off runs the `cancelled` and `skipped` ones and nothing else (a dispatch aborted before it was called reports nothing). Indexes are positions in the input, skipped actions included. The dispatcher logs a warning, `Action <id> failed`, for a `failed` result only; a `cancelled` or `skipped` one logs nothing. `hasMatching(actions, trigger, accept?)` says whether a trigger would run anything, so a caller can skip building a context. `dispatchSync` starts the same dispatch and logs a rejection.

Each parsed entry has a serial lane: its runs never overlap, plain runs queue in order and none is dropped, and an immediate item waits for the entry's run in flight (an action that awaits a dispatch reaching its own entry and lane deadlocks; a lane exists only while it has work). `dispatch` takes `lane` to split an entry's lane by a key the domain chooses, and `accept(item)` to decide a trigger item before any wait starts: `true` runs it, `false` refuses it, and `'supersede'` runs nothing but ends the item's pending or queued debounced run in the lane, as a newer run would. A trigger item with `debounce` (a number of milliseconds, or `{ wait, maxWait }`; a domain lets a trigger take it by including `debounceSchema` in that trigger's options) keeps only its newest pending run, aborts the run of the same item in flight when it fires and starts after that run settled. The run is detached from the dispatch: its result goes to `new ActionDispatcher(registry, { onResults })`, and its `shouldContinue: false` stops only itself. A debounced item in a group is a `parseActions` issue. `new ActionDispatcher(registry, { mergeContext })` combines the context of a debounced run replaced before it finished (waiting, queued behind an earlier run, or in flight and aborted by the newer run) with that of the run that replaces it (`mergeContext(replaced, next)`), so what the earlier runs carried is not lost; a run that finished or that `cancel()` aborted passes nothing on, and without the option the newest context is used. `flush()` starts the pending debounced runs now and frees the ones that already fired, queued or in flight, from the signal of their dispatch (its promise resolves when they settled; a caller that must not wait does not await it, and the lane keeps the order), `cancel()` drops the pending runs and aborts the debounced runs that fired (a plain run follows only the signal of its own dispatch). `cancel()` is also what an owner calls when it ends.
