# @schema-engine/actions

Registered behaviour that runs from plain data. You define an action once in code. A workflow is a JSON array of action entries that name registered actions by `$type`: entries run in order, an entry that is a list runs in parallel, and a failure can stop the rest and cancel the group. `parseActions` checks a workflow against the registrations before anything runs. The package knows no domain and has no UI.

## Install

```bash
pnpm add @schema-engine/actions @schema-engine/registry zod
```

Install the [Standard Schema](https://standardschema.dev/) validator you prefer. The example uses `zod/mini`.

## Example

```ts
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
		return { success: true };
	},
});

const registry = createRegistry('Action', [notify]);

export async function run(input: unknown, sent: string[]) {
	const parsed = parseActions(registry, input);
	if (!parsed.success) return { issues: parsed.issues };
	const dispatcher = new ActionDispatcher(registry);
	return { results: await dispatcher.dispatch({ actions: parsed.data, trigger: 'save', context: { sent } }) };
}
```

`run([{ "id": "a", "$type": "notify", "channel": "ops" }], sent)` checks the entry, dispatches it for the `save` trigger and returns one result per action that ran, or that the abort of its `signal` kept from starting. `parseActions` checks `id`, `$type`, `enabled` and `triggers` itself, so a schema lists only an action's own arguments, and refuses an `id` another entry of the list already has (a group member counts in its surrounding list), as a `registry/duplicate-identity` issue at the later entry's `id`; `dispatch` rejects a sequence assembled with a repeated `id` before anything starts, since results are reported by `actionId`. An item of `triggers` is a name or an object `{ trigger, ...options }`; `parseActions` returns every item as an object, and `{ triggers: { save: null } }` tells it which triggers a domain has and which options each takes. A trigger that takes `debounce` (`debounceSchema` checks it; `debounceDelay(debounce, firstAt, now)` gives how long it waits, for a host that debounces something of its own) waits for quiet and runs only its newest pending run, detached from the dispatch and reported to the dispatcher's `onResults`; its context is the newest dispatch's, or what the dispatcher's `mergeContext(replaced, next)` makes of the context of the run it replaces, one that had not finished (waiting, queued or in flight), and the newest. Each parsed entry has a serial lane per `lane` key passed to `dispatch`, so its runs in one lane never overlap and none is dropped; `flush()` starts the pending debounced runs now and frees the ones that already fired from the signal of their dispatch, and `cancel()` drops the pending ones and aborts the fired ones; `cancel()` is also all an owner calls when it ends. An action that throws an `AbortError` (`isAbortError` checks it by name, so one from another realm counts) after its signal aborted is reported as `cancelled`, and an action the `signal` of `dispatch` aborted before it started as `skipped` (a stand-in result with `success: false`); a handler that returned keeps `succeeded` or `failed`, so a caller that re-runs what an abort cut off re-runs the `cancelled` and `skipped` ones.

## Exports

The package has one entry, `@schema-engine/actions`: `ActionDispatcher`, `parseActions`, `actionIdentities`, `defineAction`, `debounceSchema`, `debounceDelay`, `isAbortError` and the registration, entry, trigger item and result types. The registry is the one from `@schema-engine/registry`, and `parseActions` and `ActionDispatcher` take any lookup with `get($type)`.

## Documentation

- [Actions](https://schema-engine.com/docs/actions/overview): register actions, check a workflow and dispatch it.
- [Concepts](https://schema-engine.com/docs/actions/concepts): the registration, the context, trigger matching and results.
- [Sequences, parallel groups, cancellation](https://schema-engine.com/docs/actions/sequences-and-cancellation): ordering and stopping a workflow.
- [Writing actions](https://schema-engine.com/docs/actions/writing-actions): `defineAction`, a service call and testing.
- [Serialized workflows](https://schema-engine.com/docs/actions/serialized-workflows): a workflow as JSON.
- [API reference](https://schema-engine.com/docs/actions/api-reference): every export.
- [For AI agents](https://schema-engine.com/docs/schema-engine/agent-skill): the package ships its part of the agent skill.
- [Changelog](https://github.com/schema-engine/schema-engine/blob/main/packages/actions/CHANGELOG.md): what changed in each version.

## License

MIT
