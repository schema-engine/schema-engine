import { describe, test, expect, beforeEach, vi } from 'vitest';
import * as z from 'zod/mini';
import { parsed } from './parsed';
import { ActionDispatcher } from '../src/dispatcher';
import { createMutableRegistry } from '@schema-engine/registry';
import type { ActionRegistration, ActionConfigBase, AnyActionRegistration } from '../src/types';

type TestTrigger = 'submit' | 'change';

interface TestContext {
	id: string;
	metadata?: Record<string, unknown>;
}

interface TestActionConfig extends ActionConfigBase<'log'> {
	name: string;
}

const createTestRegistry = () =>
	createMutableRegistry<ActionRegistration<TestActionConfig, TestContext, TestTrigger>>('Action');

describe('ActionDispatcher', () => {
	let registry: ReturnType<typeof createTestRegistry>;
	let dispatcher: ActionDispatcher<TestContext, TestTrigger>;

	beforeEach(() => {
		registry = createTestRegistry();
		dispatcher = new ActionDispatcher(registry);
	});

	test('returns empty array when no actions provided', async () => {
		const results = await dispatcher.dispatch({
			actions: parsed(registry, []),
			trigger: 'submit',
			context: { id: 'ctx-1' },
		});
		expect(results).toEqual([]);
	});

	test('merges metadata into context with metadata property', async () => {
		let receivedMetadata: Record<string, unknown> | undefined;

		registry.register({
			$type: 'log',
			schema: z.object({ name: z.string() }),
			metadata: { name: 'Log', defaultTriggers: ['submit'] },
			execute: async (ctx) => {
				receivedMetadata = ctx.metadata;
				return { success: true };
			},
		});

		await dispatcher.dispatch({
			actions: parsed(registry, [{ id: 'a1', $type: 'log', name: 'test' }]),
			trigger: 'submit',
			context: { id: 'ctx-1', metadata: { existing: true } },
			metadata: { userId: '123' },
		});

		expect(receivedMetadata).toEqual({ existing: true, userId: '123' });
	});

	test('does not merge metadata when context lacks metadata shape', async () => {
		let receivedId: string | undefined;

		registry.register({
			$type: 'log',
			schema: z.object({ name: z.string() }),
			metadata: { name: 'Log', defaultTriggers: ['submit'] },
			execute: async (ctx) => {
				receivedId = ctx.id;
				return { success: true };
			},
		});

		await dispatcher.dispatch({
			actions: parsed(registry, [{ id: 'a1', $type: 'log', name: 'test' }]),
			trigger: 'submit',
			context: { id: 'ctx-plain' },
			metadata: { userId: '123' },
		});

		expect(receivedId).toBe('ctx-plain');
	});

	test('dispatchSync forwards to dispatch with merged context and resolves the executor', async () => {
		const executeCalls: Array<{ context: TestContext; config: TestActionConfig }> = [];

		registry.register({
			$type: 'log',
			schema: z.object({ name: z.string() }),
			metadata: { name: 'Log', defaultTriggers: ['submit'] },
			execute: async (ctx) => {
				executeCalls.push({ context: ctx, config: ctx.config });
				return { success: true };
			},
		});

		dispatcher.dispatchSync({
			actions: parsed(registry, [{ id: 'a1', $type: 'log', name: 'test' }]),
			trigger: 'submit',
			context: { id: 'ctx-1' },
			metadata: { userId: '123' },
		});

		await vi.waitFor(() => expect(executeCalls).toHaveLength(1));
		expect(executeCalls[0]!.config.id).toBe('a1');
		expect(executeCalls[0]!.context.id).toBe('ctx-1');
		expect(executeCalls[0]!.context.metadata).toEqual({ userId: '123' });
	});

	test('dispatchSync swallows executor failures and never raises to the caller', async () => {
		const executeCalls: Array<unknown> = [];
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown) => unhandled.push(reason);
		process.on('unhandledRejection', onUnhandled);

		registry.register({
			$type: 'log',
			schema: z.object({ name: z.string() }),
			metadata: { name: 'Log', defaultTriggers: ['submit'] },
			execute: async (ctx) => {
				executeCalls.push(ctx.config);
				return { success: false, error: 'handler failed' };
			},
		});

		expect(() =>
			dispatcher.dispatchSync({
				actions: parsed(registry, [{ id: 'a1', $type: 'log', name: 'test' }]),
				trigger: 'submit',
				context: { id: 'ctx-1' },
			}),
		).not.toThrow();

		await vi.waitFor(() => expect(executeCalls).toHaveLength(1));
		await new Promise((resolve) => setImmediate(resolve));

		(process as NodeJS.EventEmitter).off('unhandledRejection', onUnhandled);
		expect(executeCalls).toHaveLength(1);
		expect(unhandled).toEqual([]);
	});

	describe('hasMatching', () => {
		const logRegistration: ActionRegistration<TestActionConfig, TestContext, TestTrigger> = {
			$type: 'log',
			schema: z.object({ name: z.string() }),
			metadata: { name: 'Log', defaultTriggers: ['submit'] },
			execute: async () => ({ success: true }),
		};

		test('matches a default trigger and not another', () => {
			registry.register(logRegistration);
			const actions = [{ id: 'a1', $type: 'log', name: 'test' }];

			expect(dispatcher.hasMatching(parsed(registry, actions), 'submit')).toBe(true);
			expect(dispatcher.hasMatching(parsed(registry, actions), 'change')).toBe(false);
		});

		test('lets explicit triggers override the defaults, including inside a group', () => {
			registry.register(logRegistration);
			const actions = [[{ id: 'a1', $type: 'log', name: 'test', triggers: ['change' as const] }]];

			expect(dispatcher.hasMatching(parsed(registry, actions), 'change')).toBe(true);
			expect(dispatcher.hasMatching(parsed(registry, actions), 'submit')).toBe(false);
		});

		test('matches by the trigger name of an item, in the defaults and in the entry', () => {
			registry.register({
				...logRegistration,
				metadata: { name: 'Log', defaultTriggers: [{ trigger: 'submit' }, 'change'] },
			});
			const implicit = parsed(registry, [{ id: 'a1', $type: 'log', name: 'test' }]);
			const explicit = parsed(registry, [
				{ id: 'a2', $type: 'log', name: 'test', triggers: [{ trigger: 'change' }] },
			]);

			expect(dispatcher.hasMatching(implicit, 'submit')).toBe(true);
			expect(dispatcher.hasMatching(implicit, 'change')).toBe(true);
			expect(dispatcher.hasMatching(explicit, 'change')).toBe(true);
			expect(dispatcher.hasMatching(explicit, 'submit')).toBe(false);
		});

		test('ignores a disabled action', () => {
			registry.register(logRegistration);

			expect(
				dispatcher.hasMatching(
					parsed(registry, [{ id: 'a1', $type: 'log', name: 'test', enabled: false }]),
					'submit',
				),
			).toBe(false);
		});

		test('matches an unregistered type, which dispatch reports as a missing handler', () => {
			expect(dispatcher.hasMatching(parsed(registry, [{ id: 'a1', $type: 'missing' }]), 'submit')).toBe(true);
		});
	});
});

test('unregistered action with another trigger produces no result', async () => {
	const empty = { get: () => undefined };
	const dispatcher = new ActionDispatcher(empty);
	expect(
		await dispatcher.dispatch({
			actions: parsed(empty, [{ id: 'audit-1', $type: 'audit', triggers: ['form_submit'] }]),
			trigger: 'form_change',
			context: {},
		}),
	).toEqual([]);
});

test('runs actions that match by default or explicit triggers and skips explicit mismatches', async () => {
	const audit = {
		get: () => ({
			$type: 'audit',
			schema: z.unknown(),
			metadata: { name: 'Audit', defaultTriggers: ['form_submit'] },
			execute: () => ({ success: true, data: 'audited' }),
		}),
	};
	const dispatcher = new ActionDispatcher(audit);
	const results = await dispatcher.dispatch({
		actions: parsed(audit, [
			{ id: 'skip', $type: 'audit', triggers: ['form_change'] },
			{ id: 'default', $type: 'audit' },
			{ id: 'explicit', $type: 'audit', triggers: ['form_submit'] },
		]),
		trigger: 'form_submit',
		context: {},
	});
	expect(results).toMatchObject([
		{ success: true, data: 'audited' },
		{ success: true, data: 'audited' },
	]);
});

test('a mutable registry that gains an action after the dispatcher is built runs it', async () => {
	const registry = createMutableRegistry<ActionRegistration>('Action');
	const dispatcher = new ActionDispatcher(registry);
	registry.register({
		$type: 'notify',
		schema: z.unknown(),
		metadata: { name: 'Notify', defaultTriggers: ['submit'] },
		execute: () => ({ success: true, data: 'notified' }),
	});
	const actions = parsed(registry, [{ id: 'late', $type: 'notify' }]);

	expect(await dispatcher.dispatch({ actions, trigger: 'submit', context: {} })).toMatchObject([
		{ actionId: 'late', success: true, data: 'notified' },
	]);
});

test('an action with no registration is reported with its id and the kind of the registry', async () => {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	const registry = createMutableRegistry<ActionRegistration>('Action');
	const results = await new ActionDispatcher(registry).dispatch({
		actions: parsed(registry, [{ id: 'ghost', $type: 'missing' }]),
		trigger: 'submit',
		context: {},
	});

	expect(results).toMatchObject([
		{ actionId: 'ghost', success: false, error: 'No handler registered for action type: missing' },
	]);
	expect(error).toHaveBeenCalledWith('[schema-engine/actions]', 'No handler registered for action type: missing', {
		actionId: 'ghost',
		registry: 'Action',
	});
	error.mockRestore();
});

describe('Scenario: Diagnostics never carry the values an action passes through', () => {
	const SENTINEL_RETURNED = 'SENTINEL-RETURNED';
	const SENTINEL_THROWN = 'SENTINEL-THROWN';

	test('a failed action result with data, and a thrown plain object, are not logged', async () => {
		const logged: unknown[][] = [];
		const spies = (['info', 'warn', 'error'] as const).map((level) =>
			vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
				logged.push(args);
			}),
		);
		const registry = createMutableRegistry<AnyActionRegistration<TestContext, TestTrigger>>('Action');
		registry.register({
			$type: 'returns',
			schema: z.unknown(),
			metadata: { name: 'Returns', defaultTriggers: ['submit'] },
			execute: () => ({ success: false, error: 'nope', data: { secret: SENTINEL_RETURNED } }),
		});
		registry.register({
			$type: 'throws',
			schema: z.unknown(),
			metadata: { name: 'Throws', defaultTriggers: ['submit'] },
			execute: () => {
				throw { secret: SENTINEL_THROWN };
			},
		});

		await new ActionDispatcher(registry).dispatch({
			actions: parsed(registry, [
				{ id: 'returns', $type: 'returns' },
				{ id: 'throws', $type: 'throws' },
			]),
			trigger: 'submit',
			context: { id: 'form' },
		});

		expect(logged.length).toBeGreaterThan(0);
		for (const args of logged) {
			const serialized = JSON.stringify(args);
			expect(serialized).not.toContain(SENTINEL_RETURNED);
			expect(serialized).not.toContain(SENTINEL_THROWN);
		}
		for (const spy of spies) spy.mockRestore();
	});

	test('Scenario: a real failure is still logged: a handler that returns success false makes the logger warn that the action failed', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		const registry = createMutableRegistry<AnyActionRegistration<TestContext, TestTrigger>>('Action');
		registry.register({
			$type: 'rejects',
			schema: z.unknown(),
			metadata: { name: 'Rejects', defaultTriggers: ['submit'] },
			execute: () => ({ success: false, error: 'nope' }),
		});

		const results = await new ActionDispatcher(registry).dispatch({
			actions: parsed(registry, [{ id: 'rejects', $type: 'rejects' }]),
			trigger: 'submit',
			context: { id: 'form' },
		});

		expect(results).toMatchObject([{ actionId: 'rejects', status: 'failed' }]);
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn).toHaveBeenCalledWith('[schema-engine/actions]', 'Action rejects failed', {
			actionId: 'rejects',
			$type: 'rejects',
			error: 'nope',
		});
		warn.mockRestore();
	});

	test('a dispatch its signal aborts reports a cancelled and a skipped result, and the logger warns for neither', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		const outer = new AbortController();
		const registry = createMutableRegistry<AnyActionRegistration<TestContext, TestTrigger>>('Action');
		registry.register({
			$type: 'waits',
			schema: z.unknown(),
			metadata: { name: 'Waits', defaultTriggers: ['submit'] },
			execute: ({ signal }) =>
				new Promise((_resolve, reject) => {
					signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), {
						once: true,
					});
				}),
		});

		const running = new ActionDispatcher(registry).dispatch({
			actions: parsed(registry, [
				{ id: 'first', $type: 'waits' },
				{ id: 'second', $type: 'waits' },
			]),
			trigger: 'submit',
			context: { id: 'form' },
			signal: outer.signal,
		});
		outer.abort();

		expect(await running).toMatchObject([
			{ actionId: 'first', status: 'cancelled' },
			{ actionId: 'second', status: 'skipped' },
		]);
		expect(warn).not.toHaveBeenCalled();
		warn.mockRestore();
	});

	test('a handler that throws an Error has that Error logged', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
		const failure = new Error('boom');
		const registry = createMutableRegistry<AnyActionRegistration<TestContext, TestTrigger>>('Action');
		registry.register({
			$type: 'fails',
			schema: z.unknown(),
			metadata: { name: 'Fails', defaultTriggers: ['submit'] },
			execute: () => {
				throw failure;
			},
		});

		await new ActionDispatcher(registry).dispatch({
			actions: parsed(registry, [{ id: 'fails', $type: 'fails' }]),
			trigger: 'submit',
			context: { id: 'form' },
		});

		expect(warn).toHaveBeenCalledWith('[schema-engine/actions]', 'Action fails failed', {
			actionId: 'fails',
			$type: 'fails',
			error: 'boom',
			cause: failure,
		});
		warn.mockRestore();
	});
});

test('one mutable registry holds actions of different configs and the dispatcher runs both', async () => {
	interface AuditConfig extends ActionConfigBase<'audit'> {
		note: string;
	}
	interface PingConfig extends ActionConfigBase<'ping'> {
		url: string;
	}
	const registry = createMutableRegistry<AnyActionRegistration<TestContext, TestTrigger>>('Action');
	registry.register({
		$type: 'audit',
		schema: z.object({ note: z.string() }),
		metadata: { name: 'Audit', defaultTriggers: ['submit'] },
		execute: ({ config }: { config: AuditConfig }) => ({ success: true, data: config.note }),
	});
	registry.register({
		$type: 'ping',
		schema: z.object({ url: z.string() }),
		metadata: { name: 'Ping', defaultTriggers: ['submit'] },
		execute: ({ config }: { config: PingConfig }) => ({ success: true, data: config.url }),
	});
	const dispatcher = new ActionDispatcher(registry);

	expect(
		await dispatcher.dispatch({
			actions: parsed(registry, [
				{ id: 'a', $type: 'audit', note: 'checked' },
				{ id: 'b', $type: 'ping', url: '/health' },
			]),
			trigger: 'submit',
			context: { id: 'ctx' },
		}),
	).toMatchObject([
		{ actionId: 'a', data: 'checked' },
		{ actionId: 'b', data: '/health' },
	]);
});
