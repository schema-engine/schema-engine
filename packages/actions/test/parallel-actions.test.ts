import { runInNewContext } from 'node:vm';
import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { parsed } from './parsed';
import { ActionDispatcher, isAbortError } from '../src/dispatcher';
import { createRegistry } from '@schema-engine/registry';
import type { ActionConfigBase, ActionRegistration } from '../src/types';

type Config = ActionConfigBase & { behavior: 'wait' | 'fail' | 'optional' | 'later' };

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((done) => {
		resolve = done;
	});
	return { promise, resolve };
}

function setup(
	run: (
		config: Config,
		signal: AbortSignal,
	) => Promise<{ success: boolean; error?: string; data?: unknown; shouldContinue?: boolean }>,
) {
	const work: ActionRegistration = {
		$type: 'work',
		schema: z.any(),
		metadata: { name: 'work', description: 'work', defaultTriggers: ['submit'] },
		execute: ({ config, signal }) => run(config as Config, signal),
	};
	const registry = createRegistry('Action', [work]);
	return { dispatcher: new ActionDispatcher(registry), registry };
}

const action = (id: string, behavior: Config['behavior']): Config => ({ id, $type: 'work', behavior });

describe('parallel action groups', () => {
	test('starts eligible actions together and returns identified results in configuration order', async () => {
		const releaseA = deferred<void>();
		const releaseB = deferred<void>();
		const starts: string[] = [];
		const finishes: string[] = [];
		const { dispatcher, registry } = setup(async (config) => {
			starts.push(config.id);
			await (config.id === 'a' ? releaseA.promise : releaseB.promise);
			finishes.push(config.id);
			return { success: true, data: config.id };
		});
		const running = dispatcher.dispatch({
			actions: parsed(registry, [[action('a', 'wait'), action('b', 'wait')]]),
			trigger: 'submit',
			context: {},
		});
		await vi.waitFor(() => expect(starts).toEqual(['a', 'b']));
		releaseB.resolve();
		await vi.waitFor(() => expect(finishes).toEqual(['b']));
		releaseA.resolve();
		expect(await running).toMatchObject([
			{ actionId: 'a', data: 'a', groupIndex: 0 },
			{ actionId: 'b', data: 'b', groupIndex: 1 },
		]);
	});

	test('requests cancellation on blocking failure, waits for the sibling, and skips later actions', async () => {
		const release = deferred<void>();
		const started = deferred<void>();
		let signal: AbortSignal | undefined;
		const { dispatcher, registry } = setup(async (config, currentSignal) => {
			if (config.behavior === 'wait') {
				signal = currentSignal;
				started.resolve();
				await release.promise;
				return { success: true, data: 'completed' };
			}
			if (config.behavior === 'fail') {
				await started.promise;
				return { success: false, error: 'failed', shouldContinue: false };
			}
			throw new Error('later action must not run');
		});
		const running = dispatcher.dispatch({
			actions: parsed(registry, [[action('a', 'wait'), action('b', 'fail')], action('later', 'later')]),
			trigger: 'submit',
			context: {},
		});
		await started.promise;
		await vi.waitFor(() => expect(signal?.aborted).toBe(true));
		release.resolve();
		expect(await running).toMatchObject([
			{ actionId: 'a', success: true, status: 'succeeded', data: 'completed', cancellationRequested: true },
			{ actionId: 'b', success: false, error: 'failed' },
		]);
	});

	test('continues after nonblocking failure and returns its error', async () => {
		const { dispatcher, registry } = setup(async (config) =>
			config.behavior === 'optional'
				? { success: false, error: 'optional', shouldContinue: true }
				: { success: true },
		);
		const result = await dispatcher.dispatch({
			actions: parsed(registry, [[action('a', 'optional'), action('b', 'wait')], action('later', 'later')]),
			trigger: 'submit',
			context: {},
		});
		expect(result).toMatchObject([
			{ actionId: 'a', success: false, error: 'optional' },
			{ actionId: 'b', success: true },
			{ actionId: 'later', success: true },
		]);
	});

	test('reports a cooperative abort and retains the blocking failure', async () => {
		const started = deferred<void>();
		const { dispatcher, registry } = setup(async (config, signal) => {
			if (config.behavior === 'fail') {
				await started.promise;
				return { success: false, error: 'original', shouldContinue: false };
			}
			return new Promise((resolve, reject) => {
				signal.addEventListener('abort', () => reject(new DOMException('Stopped', 'AbortError')), {
					once: true,
				});
				started.resolve();
			});
		});
		const results = await dispatcher.dispatch({
			actions: parsed(registry, [[action('wait', 'wait'), action('fail', 'fail')]]),
			trigger: 'submit',
			context: {},
		});
		expect(results).toMatchObject([
			{ actionId: 'wait', status: 'cancelled', cancellationRequested: true },
			{ actionId: 'fail', status: 'failed', error: 'original', shouldContinue: false },
		]);
	});

	test("reports an AbortError from another realm, which is no instance of this realm's Error, as a cancellation", async () => {
		const foreign: unknown = runInNewContext("Object.assign(new Error('Stopped'), { name: 'AbortError' })");
		expect(foreign instanceof Error).toBe(false);
		const controller = new AbortController();
		const { dispatcher, registry } = setup(
			(_config, signal) =>
				new Promise((_resolve, reject) => {
					signal.addEventListener('abort', () => reject(foreign), { once: true });
				}),
		);

		const running = dispatcher.dispatch({
			actions: parsed(registry, [action('wait', 'wait')]),
			trigger: 'submit',
			context: {},
			signal: controller.signal,
		});
		controller.abort();

		expect(await running).toMatchObject([{ actionId: 'wait', status: 'cancelled', cancellationRequested: true }]);
	});

	test('an error whose name throws when read is no AbortError, so the dispatch settles with a failed result', async () => {
		const hostile = Object.defineProperty({}, 'name', {
			get() {
				throw new Error('name is unreadable');
			},
		});
		const controller = new AbortController();
		const { dispatcher, registry } = setup(
			(_config, signal) =>
				new Promise((_resolve, reject) => {
					signal.addEventListener('abort', () => reject(hostile), { once: true });
				}),
		);

		const running = dispatcher.dispatch({
			actions: parsed(registry, [action('wait', 'wait')]),
			trigger: 'submit',
			context: {},
			signal: controller.signal,
		});
		controller.abort();

		expect(await running).toMatchObject([
			{ actionId: 'wait', status: 'failed', cancellationRequested: true, cause: hostile },
		]);
		expect(isAbortError(hostile)).toBe(false);
	});

	test('filters disabled and mismatched actions within groups', async () => {
		const ran: string[] = [];
		const { dispatcher, registry } = setup(async (config) => {
			ran.push(config.id);
			return { success: true };
		});
		const results = await dispatcher.dispatch({
			actions: parsed(registry, [
				[
					{ ...action('disabled', 'wait'), enabled: false },
					{ ...action('wrong', 'wait'), triggers: ['change'] },
					action('run', 'wait'),
				],
			]),
			trigger: 'submit',
			context: {},
		});
		expect(ran).toEqual(['run']);
		expect(results).toMatchObject([{ actionId: 'run', groupIndex: 2 }]);
	});
});

test('preserves a thrown error for the caller', async () => {
	const failure = new Error('Network failed', { cause: { requestId: 'req-123' } });
	const { dispatcher, registry } = setup(async () => {
		throw failure;
	});
	const results = await dispatcher.dispatch({
		actions: parsed(registry, [action('save', 'fail')]),
		trigger: 'submit',
		context: {},
	});
	expect(results[0]).toMatchObject({ actionId: 'save', success: false, error: 'Network failed', cause: failure });
	expect(results[0].cause).toBe(failure);
});

describe('an outer signal', () => {
	test('is chained into the signal each action receives, and stops the sequence once aborted', async () => {
		const outer = new AbortController();
		const release = deferred<void>();
		const started: string[] = [];
		const seen: AbortSignal[] = [];
		const { dispatcher, registry } = setup(async (config, signal) => {
			started.push(config.id);
			seen.push(signal);
			await release.promise;
			return { success: true };
		});
		const running = dispatcher.dispatch({
			actions: parsed(registry, [action('a', 'wait'), action('b', 'wait')]),
			trigger: 'submit',
			context: {},
			signal: outer.signal,
		});
		await vi.waitFor(() => expect(started).toEqual(['a']));
		outer.abort();
		release.resolve();
		const results = await running;
		expect(seen[0]?.aborted).toBe(true);
		expect(started).toEqual(['a']);
		expect(results).toMatchObject([
			{ actionId: 'a', status: 'succeeded', cancellationRequested: true },
			{ actionId: 'b', sequenceIndex: 1, status: 'skipped', success: false, cancellationRequested: true },
		]);
	});

	test('does not report an entry that accept superseded as skipped, since it was never to run', async () => {
		const outer = new AbortController();
		const release = deferred<void>();
		const started: string[] = [];
		const { dispatcher, registry } = setup(async (config) => {
			started.push(config.id);
			await release.promise;
			return { success: true };
		});
		const running = dispatcher.dispatch({
			actions: parsed(registry, [action('a', 'wait'), action('b', 'wait'), action('c', 'wait')]),
			trigger: 'submit',
			context: {},
			signal: outer.signal,
			accept: () => 'supersede',
		});
		outer.abort();
		release.resolve();

		expect(await running).toEqual([]);
		expect(started).toEqual([]);
	});

	test('reports the entries after the one in flight that the abort kept from starting as skipped, and not the members that ran', async () => {
		const outer = new AbortController();
		const release = deferred<void>();
		const started: string[] = [];
		const { dispatcher, registry } = setup(async (config) => {
			started.push(config.id);
			await release.promise;
			return { success: true };
		});
		const running = dispatcher.dispatch({
			actions: parsed(registry, [
				[action('a', 'wait'), action('b', 'wait')],
				[action('c', 'wait')],
				action('d', 'wait'),
			]),
			trigger: 'submit',
			context: {},
			signal: outer.signal,
		});
		await vi.waitFor(() => expect(started).toEqual(['a', 'b']));
		outer.abort();
		release.resolve();

		expect(await running).toMatchObject([
			{ actionId: 'a', sequenceIndex: 0, groupIndex: 0, status: 'succeeded' },
			{ actionId: 'b', sequenceIndex: 0, groupIndex: 1, status: 'succeeded' },
			{ actionId: 'c', sequenceIndex: 1, groupIndex: 0, status: 'skipped' },
			{ actionId: 'd', sequenceIndex: 2, status: 'skipped' },
		]);
		expect(started).toEqual(['a', 'b']);
	});

	test('reports a group member that waited in its lane when the abort came as skipped', async () => {
		const outer = new AbortController();
		const release = deferred<void>();
		const started: string[] = [];
		const { dispatcher, registry } = setup(async (config) => {
			started.push(config.id);
			await release.promise;
			return { success: true };
		});
		const actions = parsed(registry, [[action('a', 'wait'), action('b', 'wait')]]);
		const first = dispatcher.dispatch({ actions, trigger: 'submit', context: {} });
		await vi.waitFor(() => expect(started).toEqual(['a', 'b']));
		const second = dispatcher.dispatch({ actions, trigger: 'submit', context: {}, signal: outer.signal });
		outer.abort();
		release.resolve();
		await first;

		expect(await second).toMatchObject([
			{ actionId: 'a', sequenceIndex: 0, groupIndex: 0, status: 'skipped' },
			{ actionId: 'b', sequenceIndex: 0, groupIndex: 1, status: 'skipped' },
		]);
		expect(started).toEqual(['a', 'b']);
	});

	test('reports a handler that threw an AbortError after the abort as cancelled, and one that returned as succeeded', async () => {
		const outer = new AbortController();
		const { dispatcher, registry } = setup(
			(config, signal) =>
				new Promise((resolve, reject) => {
					signal.addEventListener(
						'abort',
						() =>
							config.id === 'a'
								? reject(new DOMException('Stopped', 'AbortError'))
								: resolve({ success: true }),
						{ once: true },
					);
				}),
		);
		const running = dispatcher.dispatch({
			actions: parsed(registry, [[action('a', 'wait'), action('b', 'wait')]]),
			trigger: 'submit',
			context: {},
			signal: outer.signal,
		});
		outer.abort();

		expect(await running).toMatchObject([
			{ actionId: 'a', status: 'cancelled' },
			{ actionId: 'b', status: 'succeeded', cancellationRequested: true },
		]);
	});

	test('runs nothing and reports nothing when it is aborted before the dispatch', async () => {
		const outer = new AbortController();
		outer.abort();
		const started: string[] = [];
		const { dispatcher, registry } = setup(async (config) => {
			started.push(config.id);
			return { success: true };
		});
		expect(
			await dispatcher.dispatch({
				actions: parsed(registry, [action('a', 'wait')]),
				trigger: 'submit',
				context: {},
				signal: outer.signal,
			}),
		).toEqual([]);
		expect(started).toEqual([]);
	});
});
