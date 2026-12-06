import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { autoSavePlugin, type AutoSaveStorage } from '@/actions/plugins/auto-save.plugin';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';

type Triggers = ReadonlyArray<string | { trigger: string; debounce?: number }>;

/** An engine with an `input` element, a `record` action that logs each run, and the auto-save plugin over `storage`. */
function setup({
	actions,
	steps,
	storage,
	onActionResults,
	gate,
}: {
	actions: ReadonlyArray<Record<string, unknown>>;
	steps?: ReadonlyArray<Record<string, unknown>>;
	storage?: AutoSaveStorage;
	onActionResults?: (results: readonly { actionId: string }[], trigger: string) => void;
	gate?: Promise<void>;
}) {
	const log: string[] = [];
	const engine = createFormEngine({
		elements: [
			defineInput({
				value: anyValue,
				$type: 'input',
				schema: z.looseObject({ $type: z.literal('input'), name: z.string() }),
				metadata: { name: 'Input', category: 'input' },
				render: (_props: Record<string, unknown>) => null,
			}),
		],
		actions: [
			{
				$type: 'record',
				schema: z.object({}),
				metadata: { name: 'Record' },
				execute: (context: { trigger: string; config: { id: string }; formData: Record<string, unknown> }) => {
					log.push(`${context.config.id} ${context.trigger} ${JSON.stringify(context.formData.name)}`);
					return { success: true };
				},
			},
			{
				$type: 'slow',
				schema: z.object({}),
				metadata: { name: 'Slow' },
				execute: async () => {
					await gate;
					return { success: true };
				},
			},
			autoSavePlugin({
				storage: storage ?? { save: () => {}, load: () => null, remove: () => {} },
			}),
		],
	});
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm({
			id: 'draft',
			navigation: 'linear',
			steps: steps ?? [
				{ id: 'one', title: 'One', elements: [{ $type: 'input', name: 'name' }] },
				{ id: 'two', title: 'Two', elements: [{ $type: 'input', name: 'other' }] },
			],
			actions,
		}),
		host: { focus: vi.fn(), sync: vi.fn() },
		onActionResults,
	});
	const unmount = runtime.mount();
	const type = (value: string) => runtime.container.setValue('name', value);
	return { runtime, log, type, unmount };
}

const record = (id: string, triggers: Triggers) => ({ $type: 'record', id, triggers });
const slow = (id: string, triggers: Triggers) => ({ $type: 'slow', id, triggers });
const autoSave = (id: string, triggers?: Triggers) => ({ $type: 'auto_save', id, ...(triggers ? { triggers } : {}) });

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe('a form_change entry with debounce', () => {
	test('runs once, with the newest values, after the user stops typing', async () => {
		const saved: unknown[] = [];
		const { type } = setup({
			actions: [autoSave('draft', [{ trigger: 'form_change', debounce: 300 }])],
			storage: { save: (_key, data) => void saved.push(data), load: () => null, remove: () => {} },
		});

		for (const value of ['a', 'ab', 'abc']) {
			type(value);
			await vi.advanceTimersByTimeAsync(100);
		}
		await vi.advanceTimersByTimeAsync(199);
		expect(saved).toEqual([]);
		await vi.advanceTimersByTimeAsync(1);

		expect(saved).toEqual([{ name: 'abc' }]);
	});

	test('is what auto_save does by default, after 800 ms', async () => {
		const saved: unknown[] = [];
		const { type } = setup({
			actions: [autoSave('draft')],
			storage: { save: (_key, data) => void saved.push(data), load: () => null, remove: () => {} },
		});

		type('abc');
		await vi.advanceTimersByTimeAsync(799);
		expect(saved).toEqual([]);
		await vi.advanceTimersByTimeAsync(1);

		expect(saved).toEqual([{ name: 'abc' }]);
	});

	test('reports its result to onActionResults under its trigger', async () => {
		const reported: Array<[string[], string]> = [];
		const { type } = setup({
			actions: [record('audit', [{ trigger: 'form_change', debounce: 10 }])],
			onActionResults: (results, trigger) => reported.push([results.map((result) => result.actionId), trigger]),
		});

		type('abc');
		await vi.advanceTimersByTimeAsync(10);

		expect(reported).toEqual([[['audit'], 'form_change']]);
	});

	test('starts before step_leave, while the step it belongs to is current', async () => {
		const { runtime, log, type } = setup({
			actions: [record('audit', [{ trigger: 'form_change', debounce: 10_000 }]), record('leave', ['step_leave'])],
		});

		type('abc');
		expect(log).toEqual([]);
		expect(await runtime.next()).toBe('moved');

		expect(log).toEqual(['audit form_change "abc"', 'leave step_leave "abc"']);
	});

	test('starts before form_submit_start', async () => {
		const { runtime, log, type } = setup({
			steps: [{ id: 'one', title: 'One', elements: [{ $type: 'input', name: 'name' }] }],
			actions: [
				record('audit', [{ trigger: 'form_change', debounce: 10_000 }]),
				record('start', ['form_submit_start']),
			],
		});

		type('abc');
		expect(await runtime.submit()).toBe('submitted');

		expect(log).toEqual(['audit form_change "abc"', 'start form_submit_start "abc"']);
	});

	test('runs when the form unmounts, and the unmount does not cut it off', async () => {
		const { log, type, unmount } = setup({
			actions: [record('audit', [{ trigger: 'form_change', debounce: 10_000 }])],
		});

		type('abc');
		unmount();
		await vi.advanceTimersByTimeAsync(0);

		expect(log).toEqual(['audit form_change "abc"']);
	});

	test('is dropped when the form is reset first: the values typed before the reset are never reported', async () => {
		const { runtime, log, type } = setup({
			actions: [record('audit', [{ trigger: 'form_change', debounce: 300 }])],
		});

		type('abc');
		runtime.container.reset();
		await vi.advanceTimersByTimeAsync(1000);

		expect(log.filter((line) => line.includes('abc'))).toEqual([]);
	});
});

describe('a flushed save', () => {
	test('is aborted by a reset, which throws its work away', async () => {
		const signals: AbortSignal[] = [];
		const { runtime, type } = setup({
			actions: [autoSave('draft', [{ trigger: 'form_change', debounce: 10_000 }])],
			storage: {
				save: (_key, _data, options) => {
					if (options) signals.push(options.signal);
					return new Promise<void>(() => {});
				},
				load: () => null,
				remove: () => {},
			},
		});

		type('abc');
		await runtime.next();
		expect(signals).toHaveLength(1);
		expect(signals[0]?.aborted).toBe(false);

		runtime.container.reset();

		expect(signals[0]?.aborted).toBe(true);
	});
});

describe('an unmount while a save is in flight', () => {
	test('still saves the newest values once the slow earlier save settles', async () => {
		let release!: () => void;
		const slowSave = new Promise<void>((resolve) => {
			release = resolve;
		});
		const saved: unknown[] = [];
		const { type, unmount } = setup({
			actions: [autoSave('draft', [{ trigger: 'form_change', debounce: 300 }])],
			storage: {
				save: async (_key, data) => {
					if ((data as { name: string }).name === 'ab') await slowSave;
					else saved.push(data);
				},
				load: () => null,
				remove: () => {},
			},
		});

		type('ab');
		await vi.advanceTimersByTimeAsync(300);
		type('abc');
		await vi.advanceTimersByTimeAsync(300);
		unmount();
		release();
		await vi.advanceTimersByTimeAsync(0);

		expect(saved).toEqual([{ name: 'abc' }]);
	});
});

describe('a debounced entry after a slow entry', () => {
	test('is armed when the dispatch starts, so step_leave does not overtake it', async () => {
		const { runtime, log, type } = setup({
			gate: new Promise<void>(() => {}),
			actions: [
				slow('wait', ['form_change']),
				record('audit', [{ trigger: 'form_change', debounce: 10_000 }]),
				record('leave', ['step_leave']),
			],
		});

		type('abc');
		expect(await runtime.next()).toBe('moved');

		expect(log).toEqual(['audit form_change "abc"', 'leave step_leave "abc"']);
	});
});
