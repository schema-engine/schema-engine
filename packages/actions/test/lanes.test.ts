import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createMutableRegistry, createRegistry } from '@schema-engine/registry';
import { ActionDispatcher } from '../src/dispatcher';
import { parseActions } from '../src/parse-actions';
import type { ActionDispatchResult, ActionRegistration, ParsedActionSequence } from '../src/types';

interface Context {
	value?: string;
	/** Holds the run open until the test calls `release`. */
	gate?: Promise<void>;
	fail?: boolean;
}

interface Started {
	value: string | undefined;
	signal: AbortSignal;
}

function deferred() {
	let release!: () => void;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	return { gate, release };
}

const debounceOptions = z.object({
	debounce: z.optional(z.union([z.number(), z.object({ wait: z.number(), maxWait: z.optional(z.number()) })])),
});
const triggers = { change: debounceOptions, commit: debounceOptions, submit: null };

/** One `save` action that records when it starts and ends, and ignores its signal unless a test reads it. */
function setup(
	onResults?: (results: ActionDispatchResult[], trigger: string) => void,
	mergeContext?: (pending: Context, next: Context) => Context,
) {
	const log: string[] = [];
	const started: Started[] = [];
	const save: ActionRegistration<{ id: string; $type: 'save' }, Context> = {
		$type: 'save',
		schema: z.object({}),
		metadata: { name: 'Save' },
		execute: async ({ value, gate, fail, trigger, signal, config }) => {
			log.push(`start ${config.id} ${trigger} ${value}`);
			started.push({ value, signal });
			await gate;
			log.push(`end ${config.id} ${trigger} ${value}`);
			return fail ? { success: false, error: 'rejected', shouldContinue: false } : { success: true, data: value };
		},
	};
	const registry = createRegistry('Action', [save]);
	const dispatcher = new ActionDispatcher<Context>(registry, {
		...(onResults ? { onResults } : {}),
		...(mergeContext ? { mergeContext } : {}),
	});
	const parse = (...entries: Array<Record<string, unknown> | Array<Record<string, unknown>>>) => {
		const result = parseActions(registry, entries, { triggers });
		if (!result.success) throw new Error(result.issues.map((issue) => issue.message).join(', '));
		return result.data;
	};
	const dispatch = (
		actions: ParsedActionSequence,
		trigger: string,
		context: Context,
		extra: {
			lane?: string;
			signal?: AbortSignal;
			accept?: (item: { trigger: string }) => boolean | 'supersede';
		} = {},
	) => dispatcher.dispatch({ actions, trigger, context, ...extra });
	return { dispatcher, parse, dispatch, log, started };
}

const entry = (id: string, triggerItems: unknown[]) => ({ id, $type: 'save', triggers: triggerItems });

describe('debounce', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	test('runs once, with the newest context, after the changes stop', async () => {
		const results: ActionDispatchResult[][] = [];
		const { parse, dispatch, started } = setup((batch) => results.push(batch));
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 300 }]));

		for (const value of ['a', 'ab', 'abc']) {
			expect(await dispatch(actions, 'change', { value })).toEqual([]);
			await vi.advanceTimersByTimeAsync(100);
		}
		await vi.advanceTimersByTimeAsync(199);
		expect(started).toHaveLength(0);
		await vi.advanceTimersByTimeAsync(1);

		expect(started.map((run) => run.value)).toEqual(['abc']);
		expect(results).toHaveLength(1);
		expect(results[0]).toMatchObject([{ actionId: 'draft', success: true, data: 'abc', sequenceIndex: 0 }]);
	});

	test('merges the context of each replaced pending run into the newest, and starts a new window after the run fired', async () => {
		const merged: string[] = [];
		const { parse, dispatch, started } = setup(undefined, (pending, next) => {
			merged.push(`${pending.value}+${next.value}`);
			return { ...next, value: `${pending.value}${next.value}` };
		});
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 300 }]));

		for (const value of ['a', 'b', 'c']) {
			await dispatch(actions, 'change', { value });
			await vi.advanceTimersByTimeAsync(100);
		}
		await vi.advanceTimersByTimeAsync(200);
		await dispatch(actions, 'change', { value: 'd' });
		await vi.advanceTimersByTimeAsync(300);

		expect(started.map((run) => run.value)).toEqual(['abc', 'd']);
		expect(merged).toEqual(['a+b', 'ab+c']);
	});

	describe('a run replaced before it finished passes its context to the run that replaces it', () => {
		const join = (pending: Context, next: Context): Context => ({
			...next,
			value: `${pending.value}${next.value}`,
		});

		test('a run in flight that a newer run aborts: the debounce is 500, the save takes 800, edit A, pause, edit B', async () => {
			const { parse, dispatch, started } = setup(undefined, join);
			const actions = parse(entry('draft', [{ trigger: 'change', debounce: 500 }]));

			const saveEnds = new Promise<void>((resolve) => setTimeout(resolve, 500 + 800));
			await dispatch(actions, 'change', { value: 'A', gate: saveEnds });
			await vi.advanceTimersByTimeAsync(600);
			expect(started.map((run) => run.value)).toEqual(['A']);
			await dispatch(actions, 'change', { value: 'B' });
			await vi.advanceTimersByTimeAsync(2000);

			expect(started.map((run) => run.value)).toEqual(['A', 'AB']);
			expect(started[0]?.signal.aborted).toBe(true);
			expect(started[1]?.signal.aborted).toBe(false);
		});

		test('a fired run still queued behind the run in flight that a newer fire supersedes', async () => {
			const first = deferred();
			const { parse, dispatch, started } = setup(undefined, join);
			const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }]));

			await dispatch(actions, 'change', { value: 'A', gate: first.gate });
			await vi.advanceTimersByTimeAsync(100);
			await dispatch(actions, 'change', { value: 'B' });
			await vi.advanceTimersByTimeAsync(100);
			await dispatch(actions, 'change', { value: 'C' });
			await vi.advanceTimersByTimeAsync(100);
			expect(started.map((run) => run.value)).toEqual(['A']);
			first.release();
			await vi.advanceTimersByTimeAsync(0);

			expect(started.map((run) => run.value)).toEqual(['A', 'ABC']);
		});

		test('a run in flight whose context is undefined still passes it on, so the merge sees undefined and the newer context', async () => {
			const seen: Array<[string | undefined, string | undefined]> = [];
			const gate = deferred();
			const save: ActionRegistration<{ id: string; $type: 'save' }, Context | undefined> = {
				$type: 'save',
				schema: z.object({}),
				metadata: { name: 'Save' },
				execute: async ({ value }) => {
					await (value === undefined ? gate.gate : undefined);
					return { success: true };
				},
			};
			const registry = createRegistry('Action', [save]);
			const dispatcher = new ActionDispatcher<Context | undefined>(registry, {
				mergeContext: (replaced, next) => {
					seen.push([replaced?.value, next?.value]);
					return next;
				},
			});
			const result = parseActions(registry, [entry('draft', [{ trigger: 'change', debounce: 100 }])], {
				triggers,
			});
			if (!result.success) throw new Error('the actions do not parse');
			const actions = result.data;

			await dispatcher.dispatch({ actions, trigger: 'change', context: undefined });
			await vi.advanceTimersByTimeAsync(100);
			await dispatcher.dispatch({ actions, trigger: 'change', context: { value: 'B' } });
			await vi.advanceTimersByTimeAsync(100);
			gate.release();
			await vi.advanceTimersByTimeAsync(0);

			expect(seen).toEqual([[undefined, 'B']]);
		});

		test('not a run that finished, and not one that a cancel aborted', async () => {
			const held = deferred();
			const { dispatcher, parse, dispatch, started } = setup(undefined, join);
			const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }]));

			await dispatch(actions, 'change', { value: 'A' });
			await vi.advanceTimersByTimeAsync(100);
			await dispatch(actions, 'change', { value: 'B', gate: held.gate });
			await vi.advanceTimersByTimeAsync(100);
			dispatcher.cancel();
			await dispatch(actions, 'change', { value: 'C' });
			await vi.advanceTimersByTimeAsync(100);
			held.release();
			await vi.advanceTimersByTimeAsync(0);

			expect(started.map((run) => run.value)).toEqual(['A', 'B', 'C']);
		});
	});

	test('does not merge into a plain run, which has no wait to merge with', async () => {
		const merge = vi.fn((pending: Context, next: Context) => ({ ...next, value: `${pending.value}${next.value}` }));
		const { parse, dispatch, started } = setup(undefined, merge);
		const actions = parse(entry('draft', ['change']));

		await dispatch(actions, 'change', { value: 'a' });
		await dispatch(actions, 'change', { value: 'b' });

		expect(started.map((run) => run.value)).toEqual(['a', 'b']);
		expect(merge).not.toHaveBeenCalled();
	});

	test('keeps a debounced run out of the dispatch promise, so the rest of the sequence is not held back', async () => {
		const { parse, dispatch, log } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 300 }]), entry('track', ['change']));

		const results = await dispatch(actions, 'change', { value: 'a' });

		expect(results.map((result) => [result.actionId, result.sequenceIndex])).toEqual([['track', 1]]);
		expect(log).toEqual(['start track change a', 'end track change a']);
	});

	test('waits at most maxWait since the first change, so a steady stream still runs', async () => {
		const { parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: { wait: 300, maxWait: 500 } }]));

		for (const value of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {
			await dispatch(actions, 'change', { value });
			await vi.advanceTimersByTimeAsync(100);
		}

		expect(started.map((run) => run.value)).toEqual(['e']);
	});

	test('does not let an item the domain refuses restart the wait', async () => {
		const { parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 300 }]));

		await dispatch(actions, 'change', { value: 'kept' });
		await vi.advanceTimersByTimeAsync(200);
		await dispatch(actions, 'change', { value: 'refused' }, { accept: () => false });
		await vi.advanceTimersByTimeAsync(100);

		expect(started.map((run) => run.value)).toEqual(['kept']);
	});

	test('starts the newest run only after the one in flight settled, even when that one ignores its signal', async () => {
		const { parse, dispatch, started, log } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }]));
		const slow = deferred();

		await dispatch(actions, 'change', { value: 'ab', gate: slow.gate });
		await vi.advanceTimersByTimeAsync(100);
		await dispatch(actions, 'change', { value: 'abc' });
		await vi.advanceTimersByTimeAsync(100);

		expect(started.map((run) => run.value)).toEqual(['ab']);
		expect(started[0]?.signal.aborted).toBe(true);

		slow.release();
		await vi.advanceTimersByTimeAsync(0);

		expect(log).toEqual([
			'start draft change ab',
			'end draft change ab',
			'start draft change abc',
			'end draft change abc',
		]);
	});

	test('reports only the run that was not aborted', async () => {
		const results: ActionDispatchResult[][] = [];
		const { parse, dispatch } = setup((batch) => results.push(batch));
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }]));
		const slow = deferred();

		await dispatch(actions, 'change', { value: 'ab', gate: slow.gate });
		await vi.advanceTimersByTimeAsync(100);
		await dispatch(actions, 'change', { value: 'abc' });
		await vi.advanceTimersByTimeAsync(100);
		slow.release();
		await vi.advanceTimersByTimeAsync(0);

		expect(results.map((batch) => batch.map((result) => result.data))).toEqual([['abc']]);
	});

	test('does not abort a run of another trigger of the entry, which the newest waits for', async () => {
		const { parse, dispatch, started, log } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }, 'submit']));
		const sending = deferred();

		const submitted = dispatch(actions, 'submit', { value: 'send', gate: sending.gate });
		await dispatch(actions, 'change', { value: 'late' });
		await vi.advanceTimersByTimeAsync(100);

		expect(started.map((run) => run.value)).toEqual(['send']);
		expect(started[0]?.signal.aborted).toBe(false);

		sending.release();
		await submitted;
		await vi.advanceTimersByTimeAsync(0);

		expect(log).toEqual([
			'start draft submit send',
			'end draft submit send',
			'start draft change late',
			'end draft change late',
		]);
	});

	test('lets its failure with shouldContinue false stop only that run', async () => {
		const results: ActionDispatchResult[][] = [];
		const { parse, dispatch, log } = setup((batch) => results.push(batch));
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 50 }]), entry('track', ['change']));

		const first = await dispatch(actions, 'change', { value: 'a', fail: true });
		await vi.advanceTimersByTimeAsync(50);
		await dispatch(actions, 'change', { value: 'b' });
		await vi.advanceTimersByTimeAsync(50);

		expect(first.map((result) => result.actionId)).toEqual(['track']);
		expect(log.filter((line) => line.startsWith('start draft'))).toEqual([
			'start draft change a',
			'start draft change b',
		]);
		expect(results.map((batch) => [batch[0]?.success, batch[0]?.shouldContinue])).toEqual([
			[false, false],
			[true, undefined],
		]);
	});

	test('drops the pending run when the signal of its dispatch aborts', async () => {
		const { parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }]));
		const controller = new AbortController();

		await dispatch(actions, 'change', { value: 'a' }, { signal: controller.signal });
		controller.abort();
		await vi.advanceTimersByTimeAsync(500);

		expect(started).toHaveLength(0);
	});

	describe('a debounced run reads the registry when it starts, not when it was dispatched', () => {
		/** A mutable registry with one `save` that names its version, and a parse that knows `save` and `later` whatever the registry holds. */
		function mutable() {
			const ran: string[] = [];
			const results: ActionDispatchResult[][] = [];
			const registry =
				createMutableRegistry<ActionRegistration<{ id: string; $type: string }, Context>>('Action');
			const version = (
				$type: string,
				name: string,
				onRun: () => void = () => undefined,
			): ActionRegistration<{ id: string; $type: string }, Context> => ({
				$type,
				schema: z.object({}),
				metadata: { name },
				execute: ({ config }) => {
					ran.push(`${config.id} ${name}`);
					onRun();
					return { success: true };
				},
			});
			registry.register(version('save', 'v1'));
			const dispatcher = new ActionDispatcher<Context>(registry, {
				onResults: (batch) => {
					results.push(batch);
				},
			});
			const known = {
				get: (type: string) => (['save', 'later'].includes(type) ? { schema: z.object({}) } : undefined),
			};
			const parse = (...entries: Array<Record<string, unknown>>) => {
				const result = parseActions(known, entries, { triggers });
				if (!result.success) throw new Error(result.issues.map((issue) => issue.message).join(', '));
				return result.data;
			};
			const dispatch = (actions: ParsedActionSequence) =>
				dispatcher.dispatch({ actions, trigger: 'change', context: {} });
			return { registry, version, parse, dispatch, ran, results };
		}

		test('a registration replaced while the run waits runs in its place', async () => {
			const { registry, version, parse, dispatch, ran } = mutable();
			await dispatch(parse(entry('draft', [{ trigger: 'change', debounce: 300 }])));
			registry.register(version('save', 'v2'));
			await vi.advanceTimersByTimeAsync(300);

			expect(ran).toEqual(['draft v2']);
		});

		test('a registration removed while the run waits is reported as missing, and nothing runs', async () => {
			const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
			const { registry, parse, dispatch, ran, results } = mutable();
			await dispatch(parse(entry('draft', [{ trigger: 'change', debounce: 300 }])));
			registry.clear();
			await vi.advanceTimersByTimeAsync(300);

			expect(ran).toEqual([]);
			expect(results).toMatchObject([
				[{ actionId: 'draft', success: false, error: 'No handler registered for action type: save' }],
			]);
			error.mockRestore();
		});

		test('an entry an earlier action of the sequence registers keeps its debounce', async () => {
			const { registry, version, parse, dispatch, ran } = mutable();
			registry.register(version('save', 'v1', () => registry.register(version('later', 'late'))));
			await dispatch(
				parse(
					{ id: 'first', $type: 'save', triggers: [{ trigger: 'change' }] },
					{ id: 'second', $type: 'later', triggers: [{ trigger: 'change', debounce: 300 }] },
				),
			);
			expect(ran).toEqual(['first v1']);

			await vi.advanceTimersByTimeAsync(300);
			expect(ran).toEqual(['first v1', 'second late']);
		});
	});
});

describe('lanes', () => {
	test('queue the runs of one entry in order and drop none', async () => {
		const { parse, dispatch, log } = setup();
		const actions = parse(entry('audit', ['commit']));
		const first = deferred();

		const one = dispatch(actions, 'commit', { value: 'email', gate: first.gate });
		const two = dispatch(actions, 'commit', { value: 'email again' });
		await Promise.resolve();
		expect(log).toEqual(['start audit commit email']);

		first.release();
		const [firstResults, secondResults] = await Promise.all([one, two]);

		expect(log).toEqual([
			'start audit commit email',
			'end audit commit email',
			'start audit commit email again',
			'end audit commit email again',
		]);
		expect([firstResults, secondResults].map((results) => results.map((result) => result.data))).toEqual([
			['email'],
			['email again'],
		]);
	});

	test('keep runs with different lane keys apart, and runs with one key in order', async () => {
		const { parse, dispatch, log } = setup();
		const actions = parse(entry('audit', ['commit']));
		const slow = deferred();

		const email = dispatch(actions, 'commit', { value: 'email', gate: slow.gate }, { lane: 'email' });
		const name = dispatch(actions, 'commit', { value: 'name' }, { lane: 'name' });
		const emailAgain = dispatch(actions, 'commit', { value: 'email2' }, { lane: 'email' });
		await name;

		expect(log).toEqual(['start audit commit email', 'start audit commit name', 'end audit commit name']);

		slow.release();
		await Promise.all([email, emailAgain]);

		expect(log.slice(3)).toEqual([
			'end audit commit email',
			'start audit commit email2',
			'end audit commit email2',
		]);
	});

	test('keep two entries apart: one never waits for the other', async () => {
		const { parse, dispatch, log } = setup();
		const actions = parse(entry('slow', ['commit']), entry('quick', ['commit']));
		const slow = deferred();

		const first = dispatch(parse(entry('slow', ['commit'])), 'commit', { value: 'a', gate: slow.gate });
		await dispatch(parse(entry('quick', ['commit'])), 'commit', { value: 'b' });

		expect(log).toEqual(['start slow commit a', 'start quick commit b', 'end quick commit b']);
		slow.release();
		await first;
		expect(actions).toHaveLength(2);
	});

	test('belong to the parsed entry, not to its id', async () => {
		const { parse, dispatch, log } = setup();
		const one = parse(entry('same', ['commit']));
		const other = parse(entry('same', ['commit']));
		const slow = deferred();

		const pending = dispatch(one, 'commit', { value: 'a', gate: slow.gate });
		await dispatch(other, 'commit', { value: 'b' });

		expect(log).toEqual(['start same commit a', 'start same commit b', 'end same commit b']);
		slow.release();
		await pending;
	});

	test('make an immediate item wait for the run of its entry in flight, and not abort it', async () => {
		const { parse, dispatch, started, log } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 0 }, 'submit']));
		const saving = deferred();
		vi.useFakeTimers();
		try {
			await dispatch(actions, 'change', { value: 'draft', gate: saving.gate });
			await vi.advanceTimersByTimeAsync(0);
			const submit = dispatch(actions, 'submit', { value: 'send' });
			await vi.advanceTimersByTimeAsync(0);

			expect(started.map((run) => run.value)).toEqual(['draft']);
			expect(started[0]?.signal.aborted).toBe(false);

			saving.release();
			await submit;
			expect(log).toEqual([
				'start draft change draft',
				'end draft change draft',
				'start draft submit send',
				'end draft submit send',
			]);
		} finally {
			vi.useRealTimers();
		}
	});

	test('do not start a queued run whose dispatch was aborted before its turn', async () => {
		const { parse, dispatch, started } = setup();
		const actions = parse(entry('audit', ['commit']));
		const slow = deferred();
		const controller = new AbortController();

		const first = dispatch(actions, 'commit', { value: 'a', gate: slow.gate });
		const second = dispatch(actions, 'commit', { value: 'b' }, { signal: controller.signal });
		controller.abort();
		slow.release();

		expect(await second).toMatchObject([{ status: 'skipped' }]);
		await first;
		expect(started.map((run) => run.value)).toEqual(['a']);
	});
});

/**
 * The lanes the dispatcher holds for an entry, read through the field that keeps them: the dispatcher exposes no
 * count, and a lane that outlives its runs is a leak only this field shows.
 */
function lanesHeldFor(dispatcher: ActionDispatcher<Context>, action: object): number {
	const lanes: unknown = Reflect.get(dispatcher, 'lanes');
	if (!(lanes instanceof WeakMap)) throw new Error('the dispatcher no longer keeps its lanes in a WeakMap');
	const byKey: unknown = lanes.get(action);
	return byKey instanceof Map ? byKey.size : 0;
}

describe('idle lanes', () => {
	test('are not kept once their runs settled, whatever the number of lane keys', async () => {
		const { dispatcher, parse, dispatch } = setup();
		const actions = parse(entry('draft', ['commit']));
		const [action] = actions;

		for (let row = 0; row < 50; row++)
			await dispatch(actions, 'commit', { value: `row ${row}` }, { lane: `rows.${row}` });

		expect(lanesHeldFor(dispatcher, action as object)).toBe(0);
	});

	test('are kept while a run is in flight or queued, so the order holds', async () => {
		const { dispatcher, parse, dispatch, log } = setup();
		const actions = parse(entry('draft', ['commit']));
		const [action] = actions;
		const slow = deferred();

		const first = dispatch(actions, 'commit', { value: 'a', gate: slow.gate });
		const second = dispatch(actions, 'commit', { value: 'b' });
		expect(lanesHeldFor(dispatcher, action as object)).toBe(1);

		slow.release();
		await Promise.all([first, second]);
		expect(log).toEqual([
			'start draft commit a',
			'end draft commit a',
			'start draft commit b',
			'end draft commit b',
		]);
		expect(lanesHeldFor(dispatcher, action as object)).toBe(0);
	});

	test('are made again for a later run, which still waits behind the one in flight', async () => {
		const { parse, dispatch, log } = setup();
		const actions = parse(entry('draft', ['commit']));
		await dispatch(actions, 'commit', { value: 'a' });
		const slow = deferred();

		const second = dispatch(actions, 'commit', { value: 'b', gate: slow.gate });
		const third = dispatch(actions, 'commit', { value: 'c' });
		slow.release();
		await Promise.all([second, third]);

		expect(log.slice(2)).toEqual([
			'start draft commit b',
			'end draft commit b',
			'start draft commit c',
			'end draft commit c',
		]);
	});

	test('are not kept after a pending debounced run was cancelled', async () => {
		vi.useFakeTimers();
		try {
			const { dispatcher, parse, dispatch } = setup();
			const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }]));
			const [action] = actions;

			await dispatch(actions, 'change', { value: 'a' }, { lane: 'rows.1' });
			expect(lanesHeldFor(dispatcher, action as object)).toBe(1);
			dispatcher.cancel();

			expect(lanesHeldFor(dispatcher, action as object)).toBe(0);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('flush and cancel', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	test('flush starts every pending debounced run now, once, and resolves when they have settled', async () => {
		const results: ActionDispatchResult[][] = [];
		const { dispatcher, parse, dispatch, started } = setup((batch) => results.push(batch));
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 10_000 }]));

		await dispatch(actions, 'change', { value: 'abc' });
		await dispatcher.flush();

		expect(started.map((run) => run.value)).toEqual(['abc']);
		expect(results).toHaveLength(1);
		await vi.advanceTimersByTimeAsync(20_000);
		expect(started).toHaveLength(1);
	});

	test('flush frees a run from the signal of the dispatch that armed it, which cancel still aborts', async () => {
		const { dispatcher, parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 10_000 }]));
		const controller = new AbortController();
		const slow = deferred();

		await dispatch(actions, 'change', { value: 'abc', gate: slow.gate }, { signal: controller.signal });
		const flushed = dispatcher.flush();
		controller.abort();

		expect(started[0]?.signal.aborted).toBe(false);

		dispatcher.cancel();
		expect(started[0]?.signal.aborted).toBe(true);
		slow.release();
		await flushed;
	});

	test('flush frees a run its timer already started from the signal of the dispatch that armed it', async () => {
		const { dispatcher, parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }]));
		const controller = new AbortController();
		const slow = deferred();

		await dispatch(actions, 'change', { value: 'abc', gate: slow.gate }, { signal: controller.signal });
		await vi.advanceTimersByTimeAsync(100);
		expect(started.map((run) => run.value)).toEqual(['abc']);
		const flushed = dispatcher.flush();
		controller.abort();

		expect(started[0]?.signal.aborted).toBe(false);
		slow.release();
		await flushed;
	});

	test('cancel drops pending runs and aborts the one in flight', async () => {
		const { dispatcher, parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }]));
		const slow = deferred();

		await dispatch(actions, 'change', { value: 'running', gate: slow.gate });
		await vi.advanceTimersByTimeAsync(100);
		await dispatch(actions, 'change', { value: 'pending' });
		dispatcher.cancel();
		await vi.advanceTimersByTimeAsync(1000);
		slow.release();

		expect(started.map((run) => run.value)).toEqual(['running']);
		expect(started[0]?.signal.aborted).toBe(true);
	});

	test('cancel leaves a plain run in flight to the signal of its own dispatch', async () => {
		const { dispatcher, parse, dispatch, started } = setup();
		const actions = parse(entry('notify', ['submit']));
		const slow = deferred();

		const running = dispatch(actions, 'submit', { value: 'sent', gate: slow.gate });
		dispatcher.cancel();
		slow.release();

		expect(await running).toEqual([expect.objectContaining({ success: true, cancellationRequested: false })]);
		expect(started[0]?.signal.aborted).toBe(false);
	});

	test('cancel leaves the dispatcher serving a later dispatch', async () => {
		const { dispatcher, parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'change', debounce: 100 }]));

		await dispatch(actions, 'change', { value: 'dropped' });
		dispatcher.cancel();
		await vi.advanceTimersByTimeAsync(500);
		expect(started).toHaveLength(0);

		await dispatch(actions, 'change', { value: 'kept' });
		await vi.advanceTimersByTimeAsync(100);
		expect(started.map((run) => run.value)).toEqual(['kept']);
	});
});

describe("accept answering 'supersede'", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	test('runs nothing and ends the pending run of the value it replaces in its lane', async () => {
		const { parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'commit', debounce: 300 }]));

		await dispatch(actions, 'commit', { value: 'a' }, { lane: 'x' });
		await vi.advanceTimersByTimeAsync(100);
		expect(await dispatch(actions, 'commit', { value: 'b' }, { lane: 'x', accept: () => 'supersede' })).toEqual([]);
		await vi.advanceTimersByTimeAsync(500);

		expect(started).toHaveLength(0);
	});

	test('leaves the pending run of another lane alone, and an item that is run', async () => {
		const { parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'commit', debounce: 300 }]));

		await dispatch(actions, 'commit', { value: 'a' }, { lane: 'x' });
		await dispatch(actions, 'commit', { value: 'b' }, { lane: 'y', accept: () => 'supersede' });
		await vi.advanceTimersByTimeAsync(300);

		expect(started.map((run) => run.value)).toEqual(['a']);
	});

	test('does not run a plain item', async () => {
		const { parse, dispatch, started } = setup();
		const actions = parse(entry('plain', [{ trigger: 'commit' }]));

		expect(await dispatch(actions, 'commit', { value: 'a' }, { accept: () => 'supersede' })).toEqual([]);

		expect(started).toHaveLength(0);
	});

	test('takes effect before the dispatch awaits anything, and hasMatching does not count it as a run', () => {
		const { dispatcher, parse, dispatch, started } = setup();
		const actions = parse(entry('draft', [{ trigger: 'commit', debounce: 300 }]));

		void dispatch(actions, 'commit', { value: 'a' });
		void dispatch(actions, 'commit', { value: 'b' }, { accept: () => 'supersede' });
		vi.advanceTimersByTime(300);

		expect(started).toHaveLength(0);
		expect(dispatcher.hasMatching(actions, 'commit', () => 'supersede')).toBe(false);
	});
});

describe('accept and hasMatching', () => {
	test('a refused item neither runs nor matches', async () => {
		const { dispatcher, parse, dispatch, started } = setup();
		const actions = parse(entry('audit', [{ trigger: 'commit' }]));
		const accept = (item: { trigger: string }) => item.trigger !== 'commit';

		expect(await dispatch(actions, 'commit', { value: 'a' }, { accept })).toEqual([]);
		expect(dispatcher.hasMatching(actions, 'commit', accept)).toBe(false);
		expect(dispatcher.hasMatching(actions, 'commit')).toBe(true);
		expect(started).toHaveLength(0);
	});

	test('asks accept once per item, so a permit it spends is not spent before the run', async () => {
		const { parse, dispatch, started } = setup();
		const actions = parse(entry('audit', [{ trigger: 'commit' }]));
		let permit = true;
		const accept = () => {
			const granted = permit;
			permit = false;
			return granted;
		};

		const results = await dispatch(actions, 'commit', { value: 'a' }, { accept });

		expect(results).toMatchObject([{ actionId: 'audit', success: true }]);
		expect(started.map((run) => run.value)).toEqual(['a']);
	});

	test('does not ask accept when the signal of the dispatch is already aborted, so a permit is kept', async () => {
		const { parse, dispatch, started } = setup();
		const actions = parse(entry('plain', [{ trigger: 'commit' }]), [
			entry('first', [{ trigger: 'commit' }]),
			entry('second', [{ trigger: 'commit' }]),
		]);
		let permits = 3;
		const accept = () => permits-- > 0;
		const aborted = AbortSignal.abort();

		expect(await dispatch(actions, 'commit', { value: 'a' }, { accept, signal: aborted })).toEqual([]);
		expect(permits).toBe(3);

		await dispatch(actions, 'commit', { value: 'b' }, { accept });
		expect(started.map((run) => run.value)).toEqual(['b', 'b', 'b']);
	});

	test('asks accept once per item across a plain entry, a debounced one and a group', async () => {
		vi.useFakeTimers();
		try {
			const { parse, dispatch } = setup();
			const actions = parse(
				entry('plain', [{ trigger: 'commit' }]),
				entry('draft', [{ trigger: 'commit', debounce: 5 }]),
				[entry('first', [{ trigger: 'commit' }]), entry('second', [{ trigger: 'commit' }])],
			);
			const asked: string[] = [];

			await dispatch(actions, 'commit', { value: 'a' }, { accept: () => (asked.push('item'), true) });
			await vi.advanceTimersByTimeAsync(5);

			expect(asked).toHaveLength(4);
		} finally {
			vi.useRealTimers();
		}
	});

	test('sees the item that matched, with its options, whether it is the entry s own or a default', async () => {
		const seen: unknown[] = [];
		const { parse, dispatch } = setup();
		const actions = parse(entry('draft', [{ trigger: 'commit', debounce: 5 }]));
		vi.useFakeTimers();
		try {
			await dispatch(actions, 'commit', { value: 'a' }, { accept: (item) => (seen.push(item), true) });
			await vi.advanceTimersByTimeAsync(5);
		} finally {
			vi.useRealTimers();
		}

		expect(seen).toEqual([{ trigger: 'commit', debounce: 5 }]);
	});
});

describe('the logger and a cancelled run', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	/** A `draft` action that stops with an `AbortError` when its signal aborts while it waits, as a save over `fetch` does. */
	function setupAbortable() {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const results: ActionDispatchResult[] = [];
		const ended: string[] = [];
		const draft: ActionRegistration<{ id: string; $type: 'draft' }, Context> = {
			$type: 'draft',
			schema: z.object({}),
			metadata: { name: 'Draft' },
			execute: ({ signal }) =>
				new Promise((resolve, reject) => {
					const timer = setTimeout(() => {
						ended.push('saved');
						resolve({ success: true });
					}, 800);
					signal.addEventListener(
						'abort',
						() => {
							clearTimeout(timer);
							ended.push('aborted');
							reject(new DOMException('Aborted', 'AbortError'));
						},
						{ once: true },
					);
				}),
		};
		const registry = createRegistry('Action', [draft]);
		const dispatcher = new ActionDispatcher<Context>(registry, {
			onResults: (batch) => void results.push(...batch),
		});
		const parsed = parseActions(
			registry,
			[{ id: 'draft', $type: 'draft', triggers: [{ trigger: 'change', debounce: 100 }] }],
			{
				triggers,
			},
		);
		if (!parsed.success) throw new Error('the entry did not parse');
		const type = () => dispatcher.dispatch({ actions: parsed.data, trigger: 'change', context: {} });
		return { dispatcher, results, ended, type, warn, error };
	}

	afterEach(() => {
		vi.restoreAllMocks();
	});

	test('Scenario: a run a newer run of the same entry aborts is cancelled, and the logger reports no failure for it', async () => {
		const { results, ended, type, warn, error } = setupAbortable();

		await type();
		await vi.advanceTimersByTimeAsync(400);
		await type();
		await vi.advanceTimersByTimeAsync(2000);

		expect(ended).toEqual(['aborted', 'saved']);
		expect(results.map((result) => result.status)).toEqual(['succeeded']);
		expect(warn).not.toHaveBeenCalled();
		expect(error).not.toHaveBeenCalled();
	});

	test('a run that cancel() aborts is cancelled, and the logger reports no failure for it', async () => {
		const { dispatcher, results, ended, type, warn } = setupAbortable();

		await type();
		await vi.advanceTimersByTimeAsync(200);
		dispatcher.cancel();
		await vi.advanceTimersByTimeAsync(2000);

		expect(ended).toEqual(['aborted']);
		expect(results).toEqual([]);
		expect(warn).not.toHaveBeenCalled();
	});
});
