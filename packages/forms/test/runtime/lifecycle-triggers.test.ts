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

	test('a row command lists the array it changed the rows of', async () => {
		const { runtime, ran } = setup({ actions: [probe('on-change', ['form_change'])] });

		runtime.container.fieldArray('contacts').append({ email: 'c' });
		await vi.waitFor(() => expect(ran('on-change')).toHaveLength(1));

		expect(ran('on-change')[0]?.changed).toContain('contacts');
		expect(ran('on-change')[0]?.changed).toContain('contacts.2');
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
