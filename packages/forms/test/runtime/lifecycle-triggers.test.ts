import * as z from 'zod/mini';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { probe, setup, tick } from './lifecycle-fixture';

describe('form_reset', () => {
	test('a reset is its own trigger: the form_reset entry runs once and the form_change entry does not', async () => {
		const { runtime, ran } = setup({
			actions: [probe('on-reset', ['form_reset']), probe('on-change', ['form_change'])],
		});
		runtime.container.setValue('name', 'Ada');
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(1));

		runtime.container.reset();
		await tick();

		expect(ran('on-reset')).toHaveLength(1);
		expect(ran('on-change')).toHaveLength(1);
	});

	test('fires for a reset of a form with no change, and for a reset with new defaults', async () => {
		const { runtime, ran } = setup({ actions: [probe('on-reset', ['form_reset'])] });

		runtime.container.reset();
		runtime.container.reset({ name: 'Grace' });
		await vi.waitFor(() => expect(ran('on-reset')).toHaveLength(2));
		await tick();

		expect(ran('on-reset')).toHaveLength(2);
	});

	test('is fired by a reset whoever made it, once, and not for a reset while the runtime is unmounted', async () => {
		const { runtime, ran, stop } = setup({
			actions: [probe('on-reset', ['form_reset']), { $type: 'reset', id: 'clear', triggers: ['form_mount'] }],
		});
		await vi.waitFor(() => expect(ran('on-reset')).toHaveLength(1));
		await tick();
		expect(ran('on-reset')).toHaveLength(1);

		stop();
		runtime.container.reset();
		runtime.mount();
		await tick();

		expect(ran('on-reset')).toHaveLength(1);
	});

	test('a reset made while unmounted after an edit fires neither form_change nor form_reset when the runtime mounts again', async () => {
		const onChange = vi.fn();
		const { runtime, ran, stop } = setup({
			actions: [probe('on-reset', ['form_reset']), probe('on-change', ['form_change'])],
			onChange,
		});
		runtime.container.setValue('contacts.1.email', 'z');
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(1));

		stop();
		runtime.container.reset();
		onChange.mockClear();
		runtime.mount();
		await tick();

		expect(ran('on-change')).toHaveLength(1);
		expect(ran('on-reset')).toEqual([]);
		expect(onChange).toHaveBeenCalledOnce();
	});

	test('keeps calling onChange for a reset that changed the values, and does not call it for one that did not', async () => {
		const onChange = vi.fn();
		const { runtime } = setup({ onChange });
		runtime.container.setValue('name', 'Ada');
		onChange.mockClear();

		runtime.container.reset();
		expect(onChange).toHaveBeenCalledOnce();
		expect(onChange.mock.calls[0]?.[0]).toMatchObject({ contacts: [{ email: 'a' }, { email: 'b' }] });
		expect(onChange.mock.calls[0]?.[0]).not.toHaveProperty('name', 'Ada');

		onChange.mockClear();
		runtime.container.reset();
		expect(onChange).not.toHaveBeenCalled();
	});

	test('onChange never reports an edit that a form_change action discarded by resetting synchronously', async () => {
		const onChange = vi.fn();
		const { runtime } = setup({
			actions: [{ $type: 'reset_now', id: 'undo', triggers: ['form_change'] }],
			defaults: { name: 'Ada', contacts: [{ email: 'a' }] },
			onChange,
		});

		runtime.container.setValue('name', 'Grace');
		await tick();

		const reported = onChange.mock.calls.map(([values]) => (values as { name: string }).name);
		expect(reported).not.toContain('Grace');
		expect(runtime.container.getValue('name')).toBe('Ada');
	});

	test('a runtime subscriber that blurs a field while the reset is announced does not make the reset a form_change', async () => {
		const onChange = vi.fn();
		const { runtime, ran } = setup({
			actions: [probe('on-reset', ['form_reset']), probe('on-change', ['form_change'])],
			onChange,
		});
		runtime.container.setValue('contacts.0.email', 'z');
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(1));
		onChange.mockClear();
		let blurred = false;
		runtime.subscribe(() => {
			if (blurred || runtime.container.getSnapshot().generation === 0) return;
			blurred = true;
			runtime.container.blur('name');
		});

		runtime.container.reset();
		await tick();

		expect(blurred).toBe(true);
		expect(ran('on-reset')).toHaveLength(1);
		expect(ran('on-change')).toHaveLength(1);
		expect(onChange).toHaveBeenCalledOnce();
		expect(onChange.mock.calls[0]?.[0]).toMatchObject({ contacts: [{ email: 'a' }, { email: 'b' }] });
	});

	test('a reset to new defaults and an edit made before the runtime mounts: the reset fires nothing and the edit is a form_change', async () => {
		const onChange = vi.fn();
		const { runtime, ran } = setup({
			actions: [probe('on-reset', ['form_reset']), probe('on-change', ['form_change'])],
			onChange,
			mount: false,
		});
		runtime.container.reset({ name: 'Grace', contacts: [{ email: 'a' }, { email: 'b' }] });
		runtime.container.setValue('name', 'Ada');

		runtime.mount();
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(1));
		await tick();

		expect(ran('on-reset')).toEqual([]);
		expect(ran('on-change')[0]?.changed).toEqual(['name']);
		expect(onChange).toHaveBeenCalledOnce();
		expect(onChange.mock.calls[0]?.[0]).toMatchObject({ name: 'Ada' });
	});

	test('cancels the pending debounced form_change a reset leaves behind, and reports the results of form_reset', async () => {
		vi.useFakeTimers();
		try {
			const reported: string[] = [];
			const { runtime, ran } = setup({
				actions: [
					probe('draft', [{ trigger: 'form_change', debounce: 300 }]),
					probe('on-reset', ['form_reset']),
				],
				onActionResults: (_results, trigger) => void reported.push(trigger),
			});
			runtime.container.setValue('name', 'Ada');
			runtime.container.reset();
			await vi.advanceTimersByTimeAsync(1000);

			expect(ran('draft')).toEqual([]);
			expect(ran('on-reset')).toHaveLength(1);
			expect(reported).toContain('form_reset');
			expect(reported).not.toContain('form_change');
		} finally {
			vi.useRealTimers();
		}
	});
});

describe('the changed paths of form_change', () => {
	test('a change says what changed', async () => {
		const { runtime, ran } = setup({ actions: [probe('on-change', ['form_change'])] });

		runtime.container.setValue('contacts.1.email', 'z');
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(1));

		expect(ran('on-change')[0]?.changed).toEqual(['contacts.1.email']);
	});

	test('values changed and put back before form_mount settled are no change, so form_change does not fire', async () => {
		const { runtime, ran } = setup({ actions: [probe('on-change', ['form_change'])], mount: false });

		runtime.container.setValue('contacts.1.email', 'z');
		runtime.container.setValue('contacts.1.email', 'b');
		runtime.mount();
		await tick();

		expect(ran('on-change')).toEqual([]);
	});

	test('values changed and put back while the form was unmounted are no change when it mounts again', async () => {
		const { runtime, ran, stop } = setup({ actions: [probe('on-change', ['form_change'])] });
		await tick();
		stop();

		runtime.container.setValue('contacts.1.email', 'z');
		runtime.container.setValue('contacts.1.email', 'b');
		runtime.mount();
		await tick();

		expect(ran('on-change')).toEqual([]);
	});

	test('a row command lists the array it changed the rows of', async () => {
		const { runtime, ran } = setup({ actions: [probe('on-change', ['form_change'])] });

		runtime.container.fieldArray('contacts').append({ email: 'c' });
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(1));

		expect(ran('on-change')[0]?.changed).toContain('contacts');
		expect(ran('on-change')[0]?.changed).toContain('contacts.2');
	});

	test('an object key added or removed is listed as the leaf path, and its parent is not', async () => {
		const { runtime, ran } = setup({
			actions: [probe('on-change', ['form_change'])],
			defaults: { address: { line1: 'a' }, contacts: [] },
		});

		runtime.container.setValue('address.line2', 'b');
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(1));
		runtime.container.setValue('address.line1', undefined);
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(2));

		expect(ran('on-change').map((run) => run.changed)).toEqual([['address.line2'], ['address.line1']]);
	});

	test('an object added as a whole is listed itself, and not its keys', async () => {
		const { runtime, ran } = setup({ actions: [probe('on-change', ['form_change'])] });

		runtime.container.setValue('address.line2', 'b');
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(1));

		expect(ran('on-change')[0]?.changed).toEqual(['address']);
	});

	test('is absent from the context of every other trigger', async () => {
		const { runtime, ran } = setup({ actions: [probe('on-reset', ['form_reset', 'form_mount'])] });

		runtime.container.reset();
		await vi.waitFor(() => expect(ran('on-reset')).toHaveLength(2));

		expect(ran('on-reset').map((run) => run.changed)).toEqual([undefined, undefined]);
	});

	describe('with debounce', () => {
		beforeEach(() => {
			vi.useFakeTimers();
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		test('merges the paths of every update of the window, once each, and starts the next window empty', async () => {
			const { runtime, ran } = setup({ actions: [probe('draft', [{ trigger: 'form_change', debounce: 300 }])] });

			runtime.container.setValue('contacts.0.email', 'x');
			await vi.advanceTimersByTimeAsync(100);
			runtime.container.setValue('name', 'Ada');
			runtime.container.setValue('contacts.0.email', 'y');
			await vi.advanceTimersByTimeAsync(300);
			runtime.container.setValue('contacts.1.email', 'z');
			await vi.advanceTimersByTimeAsync(300);

			expect(ran('draft').map((run) => run.changed)).toEqual([
				['contacts.0.email', 'name'],
				['contacts.1.email'],
			]);
		});
	});
});

const wizardSteps = [
	{
		id: 'one',
		title: 'One',
		elements: [
			{ $type: 'text', name: 'email', rules: [{ $type: 'required' }] },
			{ $type: 'text', name: 'name' },
		],
	},
	{ id: 'two', title: 'Two', elements: [{ $type: 'text', name: 'other', rules: [{ $type: 'required' }] }] },
];
const lastStep = [
	{ id: 'only', title: 'Only', elements: [{ $type: 'text', name: 'email', rules: [{ $type: 'required' }] }] },
];
const invalidActions = [
	probe('on-invalid', ['form_submit_invalid']),
	probe('on-start', ['form_submit_start']),
	probe('on-step-invalid', ['step_invalid']),
	probe('on-leave', ['step_leave']),
];

describe('form_submit_invalid', () => {
	test('a refused submit is reported with the failing paths, and no form_submit_start entry runs', async () => {
		const { runtime, ran } = setup({ actions: invalidActions, steps: lastStep, defaults: {} });

		expect(await runtime.submit()).toBe('invalid');
		await tick();

		expect(ran('on-invalid')).toHaveLength(1);
		expect(ran('on-invalid')[0]?.invalid).toEqual(['email']);
		expect(ran('on-start')).toEqual([]);
		expect(ran('on-step-invalid')).toEqual([]);
	});

	test('fires when the submission count goes up, even when a reset during the landing on the first error cancels the command', async () => {
		const { runtime, ran, held } = setup({
			actions: [...invalidActions, { $type: 'hold', id: 'on-leave-hold', triggers: ['step_leave'] }],
			steps: wizardSteps,
			navigation: 'free',
			defaults: { other: 'x' },
		});
		const arrival = runtime.goTo('two');
		await vi.waitFor(() => expect(held).toHaveLength(1));
		held[0]?.release();
		expect(await arrival).toBe('moved');
		const seen: number[] = [];
		runtime.subscribe(() => void seen.push(runtime.getSnapshot().submission.submitCount));

		const outcome = runtime.submit();
		await vi.waitFor(() => expect(held).toHaveLength(2));
		runtime.container.reset();

		expect(await outcome).toBe('cancelled');
		await tick();
		expect(seen).toContain(1);
		expect(ran('on-invalid').map((run) => run.invalid)).toEqual([['email']]);
	});

	test('fires once with the failing paths when a listener of the refusal resets the form', async () => {
		const { runtime, ran } = setup({ actions: invalidActions, steps: lastStep, defaults: {} });
		let reset = false;
		runtime.subscribe(() => {
			if (reset || runtime.getSnapshot().submission.submitCount === 0) return;
			reset = true;
			runtime.container.reset();
		});

		await runtime.submit();
		await tick();

		expect(reset).toBe(true);
		expect(ran('on-invalid').map((run) => run.invalid)).toEqual([['email']]);
	});

	test('runs the actions of the step that refused, with its own context, when a listener of the refusal resets the form to the first step', async () => {
		const { runtime, ran } = setup({
			actions: [],
			steps: [
				{
					id: 'one',
					title: 'One',
					elements: [{ $type: 'text', name: 'email' }],
					actions: [probe('first-invalid', ['form_submit_invalid'])],
				},
				{
					id: 'two',
					title: 'Two',
					elements: [{ $type: 'text', name: 'other', rules: [{ $type: 'required' }] }],
					actions: [probe('last-invalid', ['form_submit_invalid'])],
				},
			],
			defaults: { email: 'a' },
		});
		expect(await runtime.next()).toBe('moved');
		let reset = false;
		runtime.subscribe(() => {
			if (reset || runtime.getSnapshot().submission.submitCount === 0) return;
			reset = true;
			runtime.container.reset();
		});

		await runtime.submit();
		await tick();

		expect(reset).toBe(true);
		expect(ran('first-invalid')).toEqual([]);
		expect(ran('last-invalid').map((run) => run.invalid)).toEqual([['other']]);
	});

	test('does not fire for a submit that passed, and fires again for each refused attempt', async () => {
		const { runtime, ran } = setup({ actions: invalidActions, steps: lastStep, defaults: {} });

		await runtime.submit();
		await runtime.submit();
		runtime.container.setValue('email', 'a@b.c');
		expect(await runtime.submit()).toBe('submitted');
		await tick();

		expect(ran('on-invalid')).toHaveLength(2);
		expect(ran('on-start')).toHaveLength(1);
	});

	test('fires with no paths when validation could not run', async () => {
		const { runtime, ran } = setup({
			actions: invalidActions,
			steps: [
				{ id: 'only', title: 'Only', elements: [{ $type: 'text', name: 'email', rules: [{ $type: 'boom' }] }] },
			],
			defaults: { email: 'a' },
		});

		expect(await runtime.submit()).toBe('failed');
		await tick();

		expect(ran('on-invalid').map((run) => run.invalid)).toEqual([[]]);
		expect(ran('on-start')).toEqual([]);
	});

	test('fires with the paths the values mismatch at when they do not match the application schema', async () => {
		const { runtime, ran } = setup({
			actions: invalidActions,
			steps: [{ id: 'only', title: 'Only', elements: [{ $type: 'text', name: 'email' }] }],
			defaults: { email: 'a' },
			values: z.object({ email: z.string().check(z.minLength(5)) }),
		});

		expect(await runtime.submit()).toBe('failed');
		await tick();

		expect(ran('on-invalid').map((run) => run.invalid)).toEqual([['email']]);
		expect(ran('on-start')).toEqual([]);
	});
});

describe('step_invalid', () => {
	test('Next refused by validation is reported with the failing paths, and the step is not left', async () => {
		const { runtime, ran } = setup({ actions: invalidActions, steps: wizardSteps, defaults: {} });

		expect(await runtime.next()).toBe('invalid');
		await tick();

		expect(ran('on-step-invalid').map((run) => run.invalid)).toEqual([['email']]);
		expect(ran('on-leave')).toEqual([]);
		expect(ran('on-invalid')).toEqual([]);
	});

	test('submit on a step that is not the last is a refused Next, and a jump forward over a failing step reports it', async () => {
		const { runtime, ran } = setup({ actions: invalidActions, steps: wizardSteps, defaults: {} });

		expect(await runtime.submit()).toBe('invalid');
		runtime.container.setValue('email', 'a@b.c');
		expect(await runtime.next()).toBe('moved');
		expect(await runtime.back()).toBe('moved');
		runtime.container.setValue('email', '');
		expect(await runtime.goTo('two')).toBe('invalid');
		await tick();

		expect(ran('on-step-invalid').map((run) => run.invalid)).toEqual([['email'], ['email']]);
		expect(ran('on-invalid')).toEqual([]);
	});

	test('reports the paths that refused a jump, and focuses none of them, when an action of the step it lands on fixes them', async () => {
		const { runtime, ran, host } = setup({
			actions: [probe('on-step-invalid', ['step_invalid'])],
			steps: [
				{ id: 'one', title: 'One', elements: [{ $type: 'text', name: 'name' }] },
				{
					id: 'two',
					title: 'Two',
					elements: [{ $type: 'text', name: 'phone', rules: [{ $type: 'required' }] }],
					actions: [{ $type: 'set', id: 'fix', triggers: ['step_enter'], name: 'phone', value: '123' }],
				},
				{ id: 'three', title: 'Three', elements: [{ $type: 'text', name: 'other' }] },
			],
			defaults: { phone: 'x' },
		});
		expect(await runtime.next()).toBe('moved');
		expect(await runtime.next()).toBe('moved');
		expect(await runtime.goTo('one')).toBe('moved');
		runtime.container.setValue('phone', '');

		expect(await runtime.goTo('three')).toBe('invalid');
		await tick();

		expect(runtime.getSnapshot().current).toBe('two');
		expect(ran('on-step-invalid').map((run) => run.invalid)).toEqual([['phone']]);
		expect(host.focus).not.toHaveBeenCalled();
	});

	test('fires nothing for a move that validation allowed', async () => {
		const { runtime, ran } = setup({ actions: invalidActions, steps: wizardSteps, defaults: { email: 'a' } });

		expect(await runtime.next()).toBe('moved');
		await tick();

		expect(ran('on-step-invalid')).toEqual([]);
		expect(ran('on-leave')).toHaveLength(1);
	});
});

describe('form_unmount', () => {
	test('an unmount runs its entry once, with a signal the unmount does not abort', async () => {
		const { ran, stop } = setup({ actions: [probe('on-unmount', ['form_unmount'])] });

		stop();
		await tick();

		expect(ran('on-unmount')).toHaveLength(1);
		expect(ran('on-unmount')[0]?.signal.aborted).toBe(false);
	});

	test('runs once per unmount, and not for a cleanup called again', async () => {
		const { runtime, ran, stop } = setup({ actions: [probe('on-unmount', ['form_unmount'])] });

		stop();
		stop();
		const remount = runtime.mount();
		remount();
		await tick();

		expect(ran('on-unmount')).toHaveLength(2);
	});

	test('runs after the pending debounced runs were started, and reports no result', async () => {
		const reported: string[] = [];
		const { runtime, runs, stop } = setup({
			actions: [
				probe('draft', [{ trigger: 'form_change', debounce: 10_000 }]),
				probe('on-unmount', ['form_unmount']),
			],
			onActionResults: (_results, trigger) => void reported.push(trigger),
		});
		runtime.container.setValue('name', 'Ada');

		stop();
		await tick();

		expect(runs.map((run) => run.id)).toEqual(['draft', 'on-unmount']);
		expect(reported).not.toContain('form_unmount');
	});

	test('keeps running after the unmount aborted the triggers in flight, which it does not wait for', async () => {
		const { runtime, held, ran, stop } = setup({
			actions: [{ $type: 'hold', id: 'slow', triggers: ['form_change'] }, probe('on-unmount', ['form_unmount'])],
		});
		runtime.container.setValue('name', 'Ada');
		await vi.waitFor(() => expect(held).toHaveLength(1));

		stop();
		await tick();

		expect(held[0]?.signal.aborted).toBe(true);
		expect(ran('on-unmount')).toHaveLength(1);
		expect(ran('on-unmount')[0]?.signal.aborted).toBe(false);
	});

	test('fires nothing for a runtime that never mounted', async () => {
		const { runtime, ran } = setup({ actions: [probe('on-unmount', ['form_unmount'])], mount: false });

		await tick();

		expect(ran('on-unmount')).toEqual([]);
		expect(runtime.getSnapshot().current).toBe('main');
	});
});

describe('form_mount after an unmount', () => {
	const holdMount = [{ $type: 'hold', id: 'prefill', triggers: ['form_mount'] }];

	test('runs again on the next mount when an unmount aborted it before it settled', async () => {
		const { runtime, held, stop } = setup({ actions: holdMount });
		await vi.waitFor(() => expect(held).toHaveLength(1));

		stop();
		runtime.mount();
		await vi.waitFor(() => expect(held).toHaveLength(2));
		held.forEach((entry) => entry.release());
		await tick();

		expect(held.map((entry) => entry.endedAborted)).toEqual([true, false]);
	});

	test('does not run again once it settled, however often the form unmounts and mounts', async () => {
		const { runtime, held, stop } = setup({ actions: holdMount });
		await vi.waitFor(() => expect(held).toHaveLength(1));
		held[0]?.release();
		await tick();

		stop();
		runtime.mount();
		await tick();

		expect(held).toHaveLength(1);
	});

	test('does not run again when the form unmounts from the callback that reports the finished run', async () => {
		let stop: (() => void) | undefined;
		const { runtime, runs } = setup({
			actions: [probe('prefill', ['form_mount'])],
			onActionResults: () => stop?.(),
			mount: false,
		});
		stop = runtime.mount();
		await tick();
		runtime.mount();
		await tick();

		expect(runs.map((run) => run.id)).toEqual(['prefill']);
	});

	test('does not run again when a reset aborted it before the unmount', async () => {
		const { runtime, held, stop } = setup({ actions: holdMount });
		await vi.waitFor(() => expect(held).toHaveLength(1));

		runtime.container.reset();
		stop();
		runtime.mount();
		await tick();

		expect(held).toHaveLength(1);
	});

	test('runs again after each unmount that aborted it, and completes once', async () => {
		const { runtime, held, stop } = setup({ actions: holdMount });
		await vi.waitFor(() => expect(held).toHaveLength(1));
		stop();
		const stopSecond = runtime.mount();
		await vi.waitFor(() => expect(held).toHaveLength(2));
		stopSecond();
		runtime.mount();
		await vi.waitFor(() => expect(held).toHaveLength(3));
		held.forEach((entry) => entry.release());
		await tick();

		expect(held.filter((entry) => entry.endedAborted === false)).toHaveLength(1);
	});

	test('runs again only the action an unmount kept from starting, not the group whose handlers returned', async () => {
		const { runtime, runs, hooks } = setup({
			actions: [
				[probe('a', ['form_mount']), { $type: 'unmount_now', id: 'b', triggers: ['form_mount'] }],
				probe('c', ['form_mount']),
			],
			mount: false,
		});
		hooks.unmount = runtime.mount();
		await tick();
		expect(runs.map((run) => run.id)).toEqual(['a', 'b']);

		runtime.mount();
		await tick();

		expect(runs.map((run) => run.id)).toEqual(['a', 'b', 'c']);
	});

	test('runs again only the second of two form_mount actions that share an id, when the unmount came after the first returned', async () => {
		const { runtime, runs, hooks } = setup({
			actions: [
				{ $type: 'unmount_now', id: 'shared', triggers: ['form_mount'] },
				probe('shared', ['form_mount']),
			],
			mount: false,
		});
		hooks.unmount = runtime.mount();
		await tick();
		expect(runs).toHaveLength(1);

		runtime.mount();
		await tick();

		expect(runs).toHaveLength(2);
	});

	test('does not run again an action whose handler returned before the unmount was processed', async () => {
		const { runtime, runs, hooks } = setup({
			actions: [probe('a', ['form_mount']), { $type: 'unmount_now', id: 'b', triggers: ['form_mount'] }],
			mount: false,
		});
		hooks.unmount = runtime.mount();
		await tick();
		runtime.mount();
		await tick();

		expect(runs.map((run) => run.id)).toEqual(['a', 'b']);
	});

	test.each(Array.from({ length: 16 }, (_, depth) => depth))(
		'runs once when the unmount comes %i microtasks after the form_mount dispatch started, whether or not its actions had finished',
		async (depth) => {
			const { runtime, runs } = setup({ actions: [probe('prefill', ['form_mount'])], mount: false });
			const stop = runtime.mount();
			let chain = Promise.resolve();
			for (let step = 0; step < depth; step += 1) chain = chain.then(() => undefined);
			await chain;
			stop();
			runtime.mount();
			await tick();

			expect(runs.map((run) => run.id)).toEqual(['prefill']);
		},
	);
});
