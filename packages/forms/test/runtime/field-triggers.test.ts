import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { probe, setup, tick } from './lifecycle-fixture';

type Fixture = ReturnType<typeof setup>;

/** A form with a field no rule checks, one with a rule that is held until the test says so, one that is required, and rows of emails. */
const steps = [
	{
		id: 'main',
		title: 'Main',
		elements: [
			{ $type: 'text', name: 'name' },
			{ $type: 'text', name: 'username', rules: [{ $type: 'gate' }] },
			{ $type: 'text', name: 'email', rules: [{ $type: 'required' }] },
			{ $type: 'rows', name: 'contacts', elements: [{ $type: 'text', name: 'email' }] },
		],
	},
];
const defaultValues = { name: '', username: '', email: 'a@b.c', contacts: [{ email: 'a' }, { email: 'b' }] };

const form = (options: Parameters<typeof setup>[0] = {}) => setup({ steps, defaults: defaultValues, ...options });

/** What the user does in a field: arrives, changes it when `value` is given, and leaves. */
function visit(runtime: Fixture['runtime'], path: string, value?: unknown) {
	runtime.container.focus(path, { source: 'user' });
	if (value !== undefined) runtime.container.setValue(path, value);
	runtime.container.blur(path);
}

describe('field_commit', () => {
	test('runs once, with the path and the new value, when the user changes a field and leaves it', async () => {
		const { runtime, ran } = form({ actions: [probe('save', ['field_commit'])] });

		visit(runtime, 'name', 'Ada');
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));
		await tick();

		expect(ran('save')).toHaveLength(1);
		expect(ran('save')[0]?.field).toMatchObject({ path: 'name', value: 'Ada', source: 'user' });
	});

	test('carries the value at focus as previous, the focus source, and valid once the commit was checked', async () => {
		const { runtime, ran } = form({
			actions: [probe('save', ['field_commit'])],
			defaults: { ...defaultValues, name: 'Ada' },
		});

		runtime.container.focus('name', { source: 'program' });
		runtime.container.setValue('name', 'Grace');
		runtime.container.blur('name');
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));

		expect(ran('save')[0]?.field).toEqual({
			path: 'name',
			value: 'Grace',
			previous: 'Ada',
			valid: true,
			source: 'program',
		});
		expect(ran('save')[0]?.trigger).toBe('field_commit');
	});

	test('says the committed value is not valid when the field fails its rules', async () => {
		const { runtime, ran } = form({ actions: [probe('save', ['field_commit'])] });

		visit(runtime, 'email', '');
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));

		expect(ran('save')[0]?.field).toMatchObject({ path: 'email', value: '', previous: 'a@b.c', valid: false });
	});

	test('fires nothing for a visit that changes nothing, nor for a value put back', async () => {
		const { runtime, ran } = form({ actions: [probe('save', ['field_commit'])] });

		visit(runtime, 'name');
		runtime.container.focus('name', { source: 'user' });
		runtime.container.setValue('name', 'Ada');
		runtime.container.setValue('name', '');
		runtime.container.blur('name');
		await tick();

		expect(ran('save')).toHaveLength(0);
	});

	test('is fired by a visit only: a value written with no visit, a reset and a row command are no commit', async () => {
		const { runtime, ran } = form({ actions: [probe('save', ['field_commit'])] });

		runtime.container.setValue('name', 'Ada');
		runtime.container.blur('name');
		runtime.container.reset();
		runtime.container.fieldArray('contacts').append({ email: 'c' });
		await tick();

		expect(ran('save')).toHaveLength(0);
	});

	test('fires nothing while the runtime is unmounted, and again once it is mounted', async () => {
		const { runtime, ran, stop } = form({ actions: [probe('save', ['field_commit'])] });

		stop();
		visit(runtime, 'name', 'Ada');
		await tick();
		expect(ran('save')).toHaveLength(0);

		runtime.mount();
		visit(runtime, 'name', 'Grace');
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));
	});

	test('is answered by the form wide actions of the current step, never attached to an element', async () => {
		const { runtime, ran } = setup({
			steps: [
				{
					id: 'one',
					title: 'One',
					elements: [{ $type: 'text', name: 'name' }],
					actions: [probe('step-save', ['field_commit'])],
				},
				{ id: 'two', title: 'Two', elements: [{ $type: 'text', name: 'other' }] },
			],
			actions: [probe('form-save', ['field_commit'])],
		});

		visit(runtime, 'name', 'Ada');
		await vi.waitFor(() => expect(ran('step-save')).toHaveLength(1));

		expect(ran('form-save')).toHaveLength(1);
	});

	test('is reported through onActionResults with its trigger', async () => {
		const onActionResults = vi.fn();
		const { runtime } = form({ actions: [probe('save', ['field_commit'])], onActionResults });

		visit(runtime, 'name', 'Ada');

		await vi.waitFor(() => expect(onActionResults).toHaveBeenCalledWith(expect.any(Array), 'field_commit'));
	});
});

describe('field_focus', () => {
	test('runs once per visit, however many times the host reports focus inside the field', async () => {
		const { runtime, ran } = form({ actions: [probe('seen', ['field_focus'])] });

		runtime.container.focus('name', { source: 'user' });
		runtime.container.focus('name', { source: 'user' });
		runtime.container.focus('name', { source: 'user' });
		await tick();

		expect(ran('seen')).toHaveLength(1);

		runtime.container.blur('name');
		runtime.container.focus('name', { source: 'user' });
		await vi.waitFor(() => expect(ran('seen')).toHaveLength(2));
	});

	test('carries the field with its value at focus as value and previous, and no valid', async () => {
		const { runtime, ran } = form({
			actions: [probe('seen', ['field_focus'])],
			defaults: { ...defaultValues, name: 'Ada' },
		});

		runtime.container.focus('name', { source: 'user' });
		await vi.waitFor(() => expect(ran('seen')).toHaveLength(1));

		expect(ran('seen')[0]?.field).toEqual({
			path: 'name',
			value: 'Ada',
			previous: 'Ada',
			valid: undefined,
			source: 'user',
		});
		expect(ran('seen')[0]?.trigger).toBe('field_focus');
	});

	test('names the form as the source when it moved focus itself', async () => {
		const { runtime, ran } = form({ actions: [probe('seen', ['field_focus'])] });

		runtime.container.focus('contacts.0.email', { source: 'program' });

		await vi.waitFor(() => expect(ran('seen')).toHaveLength(1));
		expect(ran('seen')[0]?.field?.source).toBe('program');
	});

	test('answers a move between fields once for each, in the order of the visits', async () => {
		const { runtime, ran } = form({
			actions: [probe('seen', ['field_focus']), probe('save', ['field_commit'])],
		});

		runtime.container.focus('name', { source: 'user' });
		runtime.container.setValue('name', 'Ada');
		runtime.container.focus('contacts.0.email', { source: 'user' });
		await vi.waitFor(() => expect(ran('seen')).toHaveLength(2));
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));

		expect(ran('seen').map((run) => run.field?.path)).toEqual(['name', 'contacts.0.email']);
		expect(ran('save')[0]?.field?.path).toBe('name');
	});

	test('does not answer a visit ended by a reset', async () => {
		const { runtime, ran } = form({ actions: [probe('save', ['field_commit'])] });

		runtime.container.focus('name', { source: 'user' });
		runtime.container.setValue('name', 'Ada');
		runtime.container.reset();
		runtime.container.blur('name');
		await tick();

		expect(ran('save')).toHaveLength(0);
	});
});

describe('the lane of a field trigger is the field', () => {
	test('a run in flight for one field does not hold the commit of another', async () => {
		const { runtime, held } = form({ actions: [{ $type: 'hold', id: 'slow', triggers: ['field_commit'] }] });

		visit(runtime, 'name', 'Ada');
		visit(runtime, 'contacts.0.email', 'x');
		await vi.waitFor(() => expect(held).toHaveLength(2));

		held.forEach(({ release }) => release());
	});

	test('a second commit of the same field waits for the run in flight there', async () => {
		const { runtime, held } = form({ actions: [{ $type: 'hold', id: 'slow', triggers: ['field_commit'] }] });

		visit(runtime, 'name', 'Ada');
		await vi.waitFor(() => expect(held).toHaveLength(1));
		visit(runtime, 'name', 'Grace');
		await tick();
		expect(held).toHaveLength(1);

		held[0]?.release();
		await vi.waitFor(() => expect(held).toHaveLength(2));
		held[1]?.release();
	});

	describe('with a debounce', () => {
		beforeEach(() => {
			vi.useFakeTimers();
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		test('commits of one field within the wait run once, with the last value, and another field runs by itself', async () => {
			const { runtime, ran } = form({
				actions: [probe('save', [{ trigger: 'field_commit', debounce: 300 }])],
			});

			visit(runtime, 'name', 'Ada');
			await vi.advanceTimersByTimeAsync(100);
			visit(runtime, 'contacts.0.email', 'x');
			visit(runtime, 'name', 'Grace');
			await vi.advanceTimersByTimeAsync(299);
			expect(ran('save')).toHaveLength(0);
			await vi.advanceTimersByTimeAsync(1);

			expect(ran('save').map((run) => [run.field?.path, run.field?.value])).toEqual([
				['contacts.0.email', 'x'],
				['name', 'Grace'],
			]);
		});

		test('focus too takes a debounce', async () => {
			const { runtime, ran } = form({
				actions: [probe('seen', [{ trigger: 'field_focus', debounce: 200 }])],
			});

			runtime.container.focus('name', { source: 'user' });
			runtime.container.blur('name');
			runtime.container.focus('name', { source: 'user' });
			await vi.advanceTimersByTimeAsync(199);
			expect(ran('seen')).toHaveLength(0);
			await vi.advanceTimersByTimeAsync(1);

			expect(ran('seen')).toHaveLength(1);
		});
	});
});

describe('the validity of a commit', () => {
	test('waits for a rule still pending at the commit, and is valid once it settles valid', async () => {
		const { runtime, ran, gate } = form({ actions: [probe('save', ['field_commit'])] });

		visit(runtime, 'username', 'ada');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
		await tick();
		expect(ran('save')).toHaveLength(0);

		gate.settle(true);
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));

		expect(ran('save')[0]?.field).toMatchObject({ path: 'username', value: 'ada', valid: true });
	});

	test('is not valid when the pending rule settles invalid', async () => {
		const { runtime, ran, gate } = form({ actions: [probe('save', ['field_commit'])] });

		visit(runtime, 'username', 'ada');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
		gate.settle(false);
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));

		expect(ran('save')[0]?.field?.valid).toBe(false);
	});

	test('a newer commit of the same field supersedes the wait of the older one', async () => {
		const { runtime, ran, gate } = form({ actions: [probe('save', ['field_commit'])] });

		visit(runtime, 'username', 'ada');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
		visit(runtime, 'username', 'grace');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(2));
		gate.settle(true);
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));
		await tick();

		expect(ran('save').map((run) => run.field?.value)).toEqual(['grace']);
	});

	test('the commit of another field does not wait for it', async () => {
		const { runtime, ran, gate } = form({ actions: [probe('save', ['field_commit'])] });

		visit(runtime, 'username', 'ada');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
		visit(runtime, 'name', 'Ada');
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));

		expect(ran('save')[0]?.field?.path).toBe('name');
		gate.settle(true);
	});

	test('a reset while the check is pending drops the commit', async () => {
		const { runtime, ran, gate } = form({ actions: [probe('save', ['field_commit'])] });

		visit(runtime, 'username', 'ada');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
		runtime.container.reset();
		gate.settle(true);
		await tick();

		expect(ran('save')).toHaveLength(0);
	});

	test('an unmount while the check is pending drops the commit', async () => {
		const { runtime, ran, gate, stop } = form({ actions: [probe('save', ['field_commit'])] });

		visit(runtime, 'username', 'ada');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
		stop();
		gate.settle(true);
		await tick();

		expect(ran('save')).toHaveLength(0);
	});
});

describe('a field that a step change unmounts', () => {
	const wizard = [
		{
			id: 'first',
			title: 'First',
			elements: [{ $type: 'text', name: 'name' }],
			actions: [probe('first-save', ['field_commit'])],
		},
		{
			id: 'second',
			title: 'Second',
			elements: [{ $type: 'text', name: 'nickname' }],
			actions: [probe('second-save', ['field_commit'])],
		},
	];

	test('commits to the actions of the step that owns it, not those of the step that is current by then', async () => {
		const { runtime, ran } = setup({ steps: wizard, defaults: { name: '', nickname: '' } });

		runtime.container.focus('name', { source: 'user' });
		runtime.container.setValue('name', 'Ada');
		expect(await runtime.next()).toBe('moved');
		runtime.container.blur('name');
		await vi.waitFor(() => expect(ran('first-save')).toHaveLength(1));
		await tick();

		expect(ran('second-save')).toHaveLength(0);
		expect(ran('first-save')[0]?.field).toMatchObject({ path: 'name', value: 'Ada' });
	});

	test('a field of the current step still commits to its own step', async () => {
		const { runtime, ran } = setup({ steps: wizard, defaults: { name: '', nickname: '' } });

		visit(runtime, 'name', 'Ada');
		await vi.waitFor(() => expect(ran('first-save')).toHaveLength(1));
		await tick();

		expect(ran('second-save')).toHaveLength(0);
	});
});

describe('a field path that two steps hold', () => {
	const wizard = [
		{
			id: 'first',
			title: 'First',
			elements: [{ $type: 'text', name: 'email' }],
			actions: [probe('first-seen', ['field_focus']), probe('first-save', ['field_commit'])],
		},
		{
			id: 'second',
			title: 'Second',
			elements: [{ $type: 'text', name: 'email' }],
			actions: [probe('second-seen', ['field_focus']), probe('second-save', ['field_commit'])],
		},
	];

	test('answers a visit with the actions of the step that was current when it began', async () => {
		const { runtime, ran } = setup({ steps: wizard, defaults: { email: '' } });
		expect(await runtime.next()).toBe('moved');

		visit(runtime, 'email', 'ada@example.com');
		await vi.waitFor(() => expect(ran('second-save')).toHaveLength(1));
		await tick();

		expect(ran('second-seen')).toHaveLength(1);
		expect(ran('first-seen')).toHaveLength(0);
		expect(ran('first-save')).toHaveLength(0);
	});

	test('answers the commit of a visit that a step change outlived with the step it began in', async () => {
		const { runtime, ran } = setup({ steps: wizard, defaults: { email: '' } });

		runtime.container.focus('email', { source: 'user' });
		runtime.container.setValue('email', 'ada@example.com');
		expect(await runtime.next()).toBe('moved');
		runtime.container.blur('email');
		await vi.waitFor(() => expect(ran('first-save')).toHaveLength(1));
		await tick();

		expect(ran('second-save')).toHaveLength(0);
		expect(ran('second-seen')).toHaveLength(0);
	});
});
