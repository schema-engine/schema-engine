import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { createFormRuntime } from '@/runtime';
import { defineInput } from '@/types';
import type { BuilderActionBaseContext } from '@/types';
import { anyValue } from '../lib/any-value';

type Seen = BuilderActionBaseContext & { trigger: string; config: { id: string }; signal: AbortSignal };

/** An engine whose `record` action keeps every context it ran with, and answers as a test says. */
function setup(
	actions: ReadonlyArray<Record<string, unknown> | ReadonlyArray<Record<string, unknown>>>,
	options: {
		fields?: ReadonlyArray<Record<string, unknown>>;
		defaults?: Record<string, unknown>;
		answer?: (context: Seen) => { success: boolean; shouldContinue?: boolean } | void | Promise<void>;
		onAction?: (action: { id: string }, data: unknown) => void | Promise<void>;
	} = {},
) {
	const seen: Seen[] = [];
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
				execute: async (context: Seen) => {
					seen.push(context);
					return (await options.answer?.(context)) ?? { success: true };
				},
			},
		],
	});
	const host = { focus: vi.fn(), sync: vi.fn() };
	const runtime = createFormRuntime({
		engine,
		config: engine.validateForm({
			id: 'actions',
			steps: [{ id: 'main', title: 'Main', elements: options.fields ?? [] }],
			actions,
		}),
		defaults: options.defaults,
		host,
		onAction: options.onAction,
	});
	runtime.mount();
	return { engine, runtime, seen, host };
}

const record = (id: string, triggers: string[]) => ({ $type: 'record', id, triggers });

describe('the action context', () => {
	test('carries the container values, flat errors by path, isValid of the recorded errors and the submissions that ended', async () => {
		const { runtime, seen } = setup([record('audit', ['form_change'])], {
			fields: [{ $type: 'input', name: 'email', rules: [{ $type: 'required', message: 'Required' }] }],
			defaults: { email: '' },
		});
		await runtime.container.validate();
		runtime.container.blur('email');
		runtime.container.setValue('email', '');
		runtime.container.setValue('other', 'x');
		await vi.waitFor(() => expect(seen).toHaveLength(1));

		const context = seen[0]!;
		expect(context.errors).toEqual({ email: expect.objectContaining({ type: 'required', message: 'Required' }) });
		expect(context.isValid).toBe(false);
		expect(context.formData).toMatchObject({ email: '' });
		expect(context.metadata.userInteractions).toBe(1);
	});

	test('carries dirty by path: the fields that differ from the defaults, cleared by putting the value back and by a reset', async () => {
		const { runtime, seen } = setup([record('audit', ['form_change', 'form_reset'])], {
			fields: [
				{ $type: 'input', name: 'name' },
				{ $type: 'input', name: 'status' },
			],
			defaults: { name: 'a', status: 'draft' },
		});

		runtime.container.setValue('name', 'b');
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		expect(seen[0]?.dirty).toEqual({ name: true });

		runtime.container.setValue('name', 'a');
		await vi.waitFor(() => expect(seen).toHaveLength(2));
		expect(seen[1]?.dirty).toEqual({});

		runtime.container.setValue('status', 'sent');
		await vi.waitFor(() => expect(seen).toHaveLength(3));
		expect(seen[2]?.dirty).toEqual({ status: true });

		runtime.container.reset();
		await vi.waitFor(() => expect(seen).toHaveLength(4));
		expect([seen[3]?.trigger, seen[3]?.dirty]).toEqual(['form_reset', {}]);
	});

	test('counts a value an action wrote with setValue as dirty from the next trigger on', async () => {
		const { runtime, seen } = setup([record('prepare', ['form_submit_start', 'form_submit'])], {
			fields: [{ $type: 'input', name: 'status' }],
			defaults: { status: 'draft' },
			answer: ({ trigger, form }) => {
				if (trigger === 'form_submit_start') form.setValue('status', 'prepared');
			},
		});

		await runtime.submit();

		const start = seen.find(({ trigger }) => trigger === 'form_submit_start');
		const submit = seen.find(({ trigger }) => trigger === 'form_submit');
		expect(start?.dirty).toEqual({});
		expect(submit?.dirty).toEqual({ status: true });
		expect(submit?.formData.status).toBe('draft');
	});

	test('keeps the dirty map of one dispatch for every action of the chain, a write of an earlier action included', async () => {
		const { runtime, seen } = setup([record('first', ['form_change']), record('second', ['form_change'])], {
			fields: [
				{ $type: 'input', name: 'name' },
				{ $type: 'input', name: 'other' },
			],
			defaults: { name: 'a', other: 'o' },
			answer: ({ config, form }) => {
				if (config.id === 'first') form.setValue('other', 'x');
			},
		});

		runtime.container.setValue('name', 'b');
		await vi.waitFor(() => expect(seen.map(({ config }) => config.id)).toContain('second'));

		expect(seen.find(({ config }) => config.id === 'first')?.dirty).toEqual({ name: true });
		expect(seen.find(({ config }) => config.id === 'second')?.dirty).toEqual({ name: true });
	});

	test('shares one dirty map across the actions of a trigger, and the next trigger of a submission sees what the earlier ones wrote', async () => {
		const { runtime, seen } = setup(
			[
				record('first', ['form_submit_start', 'form_submit', 'form_submit_success']),
				record('second', ['form_submit_start', 'form_submit', 'form_submit_success']),
			],
			{
				fields: [{ $type: 'input', name: 'status' }],
				defaults: { status: 'draft' },
				answer: ({ config, trigger, form }) => {
					if (config.id !== 'first') return;
					if (trigger === 'form_submit_start') form.setValue('status', 'prepared');
					if (trigger === 'form_submit') form.setValue('status', 'draft');
				},
			},
		);

		await runtime.submit();

		const dirtyOf = (id: string, trigger: string) =>
			seen.find((context) => context.config.id === id && context.trigger === trigger)?.dirty;
		expect([dirtyOf('first', 'form_submit_start'), dirtyOf('second', 'form_submit_start')]).toEqual([{}, {}]);
		expect([dirtyOf('first', 'form_submit'), dirtyOf('second', 'form_submit')]).toEqual([
			{ status: true },
			{ status: true },
		]);
		expect([dirtyOf('first', 'form_submit_success'), dirtyOf('second', 'form_submit_success')]).toEqual([{}, {}]);
	});

	test('reads a field named toString from dirty by own key: it is not dirty until edited, and not again once restored', async () => {
		const { runtime, seen } = setup([record('audit', ['form_change'])], {
			fields: [{ $type: 'input', name: 'toString' }],
			defaults: { toString: 'a' },
		});
		const read = (index: number) => {
			const dirty = seen[index]?.dirty;
			return [dirty?.['toString'] === true, Object.hasOwn(dirty ?? {}, 'toString')];
		};

		runtime.container.setValue('toString', 'b');
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		runtime.container.setValue('toString', 'a');
		await vi.waitFor(() => expect(seen).toHaveLength(2));

		expect([read(0), read(1)]).toEqual([
			[true, true],
			[false, false],
		]);
		expect(typeof seen[1]?.dirty?.['toString']).toBe('function');
	});

	test('reads a field named toString from errors by own key: only a recorded error is there', async () => {
		const { runtime, seen } = setup([record('audit', ['form_change'])], {
			fields: [
				{ $type: 'input', name: 'toString', rules: [{ $type: 'required', message: 'Required' }] },
				{ $type: 'input', name: 'name' },
			],
			defaults: { toString: 'a', name: 'a' },
		});
		const has = (index: number) => Object.hasOwn(seen[index]?.errors ?? {}, 'toString');

		runtime.container.setValue('name', 'b');
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		runtime.container.setValue('toString', '');
		await runtime.container.validate();
		expect(Object.hasOwn(runtime.container.getSnapshot().errors, 'toString')).toBe(true);
		runtime.container.setValue('name', 'c');
		await vi.waitFor(() => expect(seen.at(-1)?.formData.name).toBe('c'));
		const withError = seen.length - 1;
		runtime.container.setValue('toString', 'v');
		await runtime.container.validate();
		expect(Object.hasOwn(runtime.container.getSnapshot().errors, 'toString')).toBe(false);
		runtime.container.setValue('name', 'd');
		await vi.waitFor(() => expect(seen.at(-1)?.formData.name).toBe('d'));

		expect([has(0), has(withError), has(seen.length - 1)]).toEqual([false, true, false]);
		expect(typeof seen[0]?.errors['toString']).toBe('function');
	});

	test('hands actions the fetch of the engine', async () => {
		const { engine, seen } = setup([record('mount', ['form_mount'])]);
		await vi.waitFor(() => expect(seen).toHaveLength(1));
		expect(seen[0]?.fetch).toBe(engine.fetch);
	});

	test('reports recorded errors as isValid and checks validity without recording any', async () => {
		const { runtime, seen, host } = setup([record('audit', ['form_change'])], {
			fields: [{ $type: 'input', name: 'email', rules: [{ $type: 'required' }] }],
			defaults: { email: 'a@b.co' },
		});
		runtime.container.setValue('email', '');
		await vi.waitFor(() => expect(seen).toHaveLength(1));

		expect(seen[0]?.isValid).toBe(true);
		await expect(seen[0]?.form.checkValidity()).resolves.toBe(false);
		expect(host.sync).toHaveBeenCalled();
		expect(runtime.container.getSnapshot().errors).toEqual({});
	});

	test('is refreshed between triggers, and keeps its form operations', async () => {
		const { runtime, seen } = setup([record('prepare', ['form_submit_start', 'form_submit'])], {
			fields: [{ $type: 'input', name: 'status' }],
			defaults: { status: 'draft' },
			answer: ({ trigger, form }) => {
				if (trigger === 'form_submit_start') form.setValue('status', 'prepared');
			},
		});

		await runtime.submit();

		expect(seen.map(({ trigger }) => trigger)).toEqual(['form_submit_start', 'form_submit']);
		expect(seen[0]?.formData).toEqual({ status: 'draft' });
		expect(seen[1]?.form).toBe(seen[0]?.form);
		expect(seen[1]?.form.getValue('status')).toBe('prepared');
	});

	test('form.reset resets the runtime (the defaults, the submission and the count) without keeping form_submit_complete from running', async () => {
		const { runtime, seen } = setup(
			[record('reset', ['form_submit_success']), record('done', ['form_submit_complete'])],
			{
				fields: [{ $type: 'input', name: 'email' }],
				defaults: { email: 'a' },
				answer: ({ trigger, form }) => {
					if (trigger === 'form_submit_success') form.reset();
				},
			},
		);
		runtime.container.setValue('email', 'b');

		expect(await runtime.submit()).toBe('submitted');

		expect(seen.map(({ trigger }) => trigger)).toEqual(['form_submit_success', 'form_submit_complete']);
		expect(runtime.container.getValue('email')).toBe('a');
		expect(runtime.getSnapshot().submission).toEqual({ status: 'success', failures: [], submitCount: 1 });
	});

	/** A two-step runtime mounted at 1 s whose `timing` action keeps the context of each of `triggers`. */
	function timedRuntime(triggers: string[]) {
		vi.setSystemTime(1_000);
		const seen: Seen[] = [];
		const engine = createFormEngine({
			actions: [
				{
					$type: 'record',
					schema: z.object({}),
					metadata: { name: 'Record' },
					execute: async (context: Seen) => {
						seen.push(context);
						return { success: true };
					},
				},
			],
		});
		const runtime = createFormRuntime({
			engine,
			config: engine.validateForm({
				id: 'timed',
				steps: [
					{ id: 'one', title: 'One', elements: [] },
					{ id: 'two', title: 'Two', elements: [] },
				],
				actions: [record('timing', triggers)],
			}),
			host: { focus: vi.fn() },
		});
		runtime.mount();
		const timings = () =>
			seen.map(({ trigger, stepId, metadata }) => ({
				trigger,
				stepId,
				stepStartTime: metadata.stepStartTime,
				stepTime: metadata.stepTime,
			}));
		return { runtime, seen, timings };
	}

	test('times the current step from when the step was entered, not from when an action first reads it', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		try {
			const { runtime, seen } = timedRuntime(['form_submit_start', 'form_reset']);

			vi.setSystemTime(4_000);
			expect(await runtime.next()).toBe('moved');
			vi.setSystemTime(9_000);
			await runtime.submit();
			vi.setSystemTime(12_000);
			runtime.container.reset();
			await vi.waitFor(() => expect(seen).toHaveLength(2));

			expect(seen.map(({ trigger, stepId, metadata }) => ({ trigger, stepId, ...metadata }))).toEqual([
				{
					trigger: 'form_submit_start',
					stepId: 'two',
					stepStartTime: 4_000,
					stepTime: 5_000,
					totalFormTime: 8_000,
					userInteractions: 0,
				},
				{
					trigger: 'form_reset',
					stepId: 'one',
					stepStartTime: 12_000,
					stepTime: 0,
					totalFormTime: 11_000,
					userInteractions: 0,
				},
			]);
		} finally {
			vi.useRealTimers();
		}
	});

	test('keeps the start of a step the runtime stays on, and times the step it leaves up to the move', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		try {
			const { runtime, seen, timings } = timedRuntime(['step_leave', 'form_reset', 'form_submit_start']);

			vi.setSystemTime(2_000);
			runtime.container.reset();
			vi.setSystemTime(3_000);
			expect(await runtime.next()).toBe('moved');
			vi.setSystemTime(5_000);
			expect(await runtime.next()).not.toBe('moved');
			vi.setSystemTime(6_000);
			await runtime.submit();
			await vi.waitFor(() => expect(seen).toHaveLength(3));

			expect(timings()).toEqual([
				{ trigger: 'form_reset', stepId: 'one', stepStartTime: 1_000, stepTime: 1_000 },
				{ trigger: 'step_leave', stepId: 'one', stepStartTime: 1_000, stepTime: 2_000 },
				{ trigger: 'form_submit_start', stepId: 'two', stepStartTime: 3_000, stepTime: 3_000 },
			]);
		} finally {
			vi.useRealTimers();
		}
	});

	test('a reset by a submit action does not abort the submit actions in flight', async () => {
		const { runtime, seen } = setup(
			[[record('reset', ['form_submit_success']), record('notify', ['form_submit_success'])]],
			{
				answer: async ({ trigger, config, form }) => {
					if (trigger !== 'form_submit_success') return;
					if (config.id === 'reset') form.reset();
					else await Promise.resolve();
				},
			},
		);

		expect(await runtime.submit()).toBe('submitted');

		expect(seen.map(({ config, signal }) => [config.id, signal.aborted])).toEqual([
			['reset', false],
			['notify', false],
		]);
	});
});

describe('the submit lifecycle', () => {
	test('gives onAction each successful action with the nested values, in lifecycle order', async () => {
		const events: string[] = [];
		const onAction = vi.fn(async () => {
			events.push('callback');
		});
		const { runtime, seen } = setup([record('save', ['form_submit'])], {
			fields: [{ $type: 'input', name: 'address.street' }],
			defaults: { address: { street: 'Main' } },
			onAction,
			answer: ({ trigger }) => void events.push(trigger),
		});

		expect(await runtime.submit()).toBe('submitted');

		expect(events).toEqual(['form_submit', 'callback']);
		expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'save' }), { address: { street: 'Main' } });
		expect(seen.at(-1)).toMatchObject({ trigger: 'form_submit', formData: { address: { street: 'Main' } } });
	});

	test('a stopping failure ends the lifecycle at that action, whichever way it fails', async () => {
		for (const callbackRejects of [false, true]) {
			const onAction = vi.fn(async () => {
				throw new Error('callback failure');
			});
			const { runtime, seen } = setup([record('first', ['form_submit']), record('second', ['form_submit'])], {
				onAction,
				answer: () => (callbackRejects ? { success: true } : { success: false, shouldContinue: false }),
			});

			expect(await runtime.submit()).toBe('failed');

			expect(seen.map(({ config }) => config.id)).toEqual(['first']);
			expect(onAction).toHaveBeenCalledTimes(callbackRejects ? 1 : 0);
			expect(runtime.getSnapshot().submission).toMatchObject({
				status: 'error',
				failures: [{ type: 'actionFailed', source: 'submission', params: { actionId: 'first' } }],
			});
		}
	});

	test('reports the outcomes of grouped submit actions once, under form_submit', async () => {
		const reported: Array<[string, string[]]> = [];
		const seen: string[] = [];
		const engine = createFormEngine({
			actions: [
				{
					$type: 'record',
					schema: z.object({}),
					metadata: { name: 'Record' },
					execute: async (context: Seen) => {
						seen.push(context.config.id);
						return context.config.id === 'bad' ? { success: false, error: 'No' } : { success: true };
					},
				},
			],
		});
		const runtime = createFormRuntime({
			engine,
			config: engine.validateForm({
				id: 'grouped',
				steps: [{ id: 'main', title: 'Main', elements: [] }],
				actions: [[record('ok', ['form_submit']), record('bad', ['form_submit'])]],
			}),
			host: { focus: vi.fn() },
			onActionResults: (results, trigger) =>
				void reported.push([trigger, results.map(({ actionId }) => actionId)]),
		});

		await runtime.submit();

		expect(seen.toSorted()).toEqual(['bad', 'ok']);
		expect(reported.filter(([trigger]) => trigger === 'form_submit')).toEqual([['form_submit', ['ok', 'bad']]]);
	});
});

describe('mounting', () => {
	test('reports a value written before the runtime mounted, and the baseline is the one the form started from', () => {
		const onChange = vi.fn();
		const engine = createFormEngine({});
		const runtime = createFormRuntime({
			engine,
			config: engine.validateForm({ id: 'early', steps: [{ id: 'main', title: 'Main', elements: [] }] }),
			host: { focus: vi.fn() },
			onChange,
		});
		runtime.container.setValue('written', 'early');
		expect(onChange).not.toHaveBeenCalled();

		runtime.mount();

		expect(onChange).toHaveBeenCalledOnce();
		expect(onChange).toHaveBeenCalledWith({ written: 'early' });
	});

	test('a step action answers the triggers of its own step only', async () => {
		const seen: string[] = [];
		const engine = createFormEngine({
			actions: [
				{
					$type: 'record',
					schema: z.object({}),
					metadata: { name: 'Record' },
					execute: async (context: Seen) => {
						seen.push(`${context.config.id}:${context.trigger}`);
						return { success: true };
					},
				},
			],
		});
		const runtime = createFormRuntime({
			engine,
			config: engine.validateForm({
				id: 'scoped',
				steps: [
					{ id: 'one', title: 'One', elements: [], actions: [record('one', ['form_change'])] },
					{ id: 'two', title: 'Two', elements: [], actions: [record('two', ['form_change'])] },
				],
			}),
			host: { focus: vi.fn() },
		});
		runtime.mount();
		runtime.container.setValue('a', 1);
		await vi.waitFor(() => expect(seen).toEqual(['one:form_change']));
		await runtime.next();
		runtime.container.setValue('a', 2);
		await vi.waitFor(() => expect(seen).toEqual(['one:form_change', 'two:form_change']));
	});
});
