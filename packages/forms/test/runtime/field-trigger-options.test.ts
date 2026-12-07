import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { matchesFields } from '@/lib/field-pattern';
import { probe, setup, tick } from './lifecycle-fixture';

const steps = [
	{
		id: 'main',
		title: 'Main',
		elements: [
			{ $type: 'text', name: 'name' },
			{ $type: 'text', name: 'email', rules: [{ $type: 'required' }] },
			{ $type: 'text', name: 'username', rules: [{ $type: 'gate' }] },
			{ $type: 'rows', name: 'contacts', elements: [{ $type: 'text', name: 'email' }] },
		],
	},
];
const defaults = { name: '', email: 'a@b.c', username: '', contacts: [{ email: 'a' }, { email: 'b' }] };
const form = (options: Parameters<typeof setup>[0] = {}) => setup({ steps, defaults, ...options });

function visit(runtime: ReturnType<typeof form>['runtime'], path: string, value?: unknown) {
	runtime.container.focus(path, { source: 'user' });
	if (value !== undefined) runtime.container.setValue(path, value);
	runtime.container.blur(path);
}

describe('matchesFields', () => {
	test.each([
		['email', 'email', true],
		['email', 'name', false],
		['contacts.*.email', 'contacts.1.email', true],
		['contacts.*.email', 'contacts.1.label', false],
		['contacts.*.email', 'contacts', true],
		['contacts.*.email', 'contacts.2', true],
		['contacts.*.email', 'contacts.2.email', true],
		['contacts.*.email', 'contacts.2.label', false],
		['contacts.*.email', 'address', false],
		['address.city', 'address', true],
		['address', 'address.city', true],
		['address.city', 'address.line1', false],
		['contacts', 'contacts.1.email', true],
		['contacts.1', 'contacts.1.email', true],
		['contacts.1', 'contacts.10.email', false],
		['*', 'name', true],
		['name', 'names', false],
	])('the pattern %s on %s: %s', (pattern, path, expected) => {
		expect(matchesFields([pattern], [path])).toBe(expected);
	});

	test('is true for no fields option, and for any path of the list that matches', () => {
		expect(matchesFields(undefined, ['name'])).toBe(true);
		expect(matchesFields(['email'], ['name', 'email'])).toBe(true);
		expect(matchesFields(['email'], ['name'])).toBe(false);
		expect(matchesFields(['email'], [])).toBe(false);
	});
});

describe('fields', () => {
	test('An entry answers only its fields', async () => {
		const { runtime, ran } = form({
			actions: [probe('save', [{ trigger: 'field_commit', fields: ['contacts.*.email'] }])],
		});

		visit(runtime, 'contacts.1.email', 'z');
		visit(runtime, 'name', 'Ada');
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));
		await tick();

		expect(ran('save').map((run) => run.field?.path)).toEqual(['contacts.1.email']);
	});

	test('field_focus answers only its fields', async () => {
		const { runtime, ran } = form({ actions: [probe('seen', [{ trigger: 'field_focus', fields: ['email'] }])] });

		runtime.container.focus('name', { source: 'user' });
		runtime.container.focus('email', { source: 'user' });
		await vi.waitFor(() => expect(ran('seen')).toHaveLength(1));
		await tick();

		expect(ran('seen').map((run) => run.field?.path)).toEqual(['email']);
	});

	test('form_change answers by its changed paths, and a run lists only the paths of the updates it answered', async () => {
		const { runtime, ran } = form({
			actions: [probe('save', [{ trigger: 'form_change', fields: ['contacts.*.email'] }])],
		});

		runtime.container.setValue('name', 'Ada');
		await tick();
		expect(ran('save')).toHaveLength(0);

		runtime.container.setValue('contacts.0.email', 'x');
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));

		expect(ran('save')[0]?.changed).toEqual(['contacts.0.email']);
	});

	test('form_change of a row that was added answers the pattern of the fields inside its rows', async () => {
		const { runtime, ran } = form({
			actions: [probe('save', [{ trigger: 'form_change', fields: ['contacts.*.email'] }])],
		});

		runtime.container.setValue('contacts', [{ email: 'a' }, { email: 'b' }, { email: 'c' }]);
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));

		expect(ran('save')[0]?.changed).toContain('contacts');
	});

	test('an entry with no fields answers every field, and an entry with an unmatched item still runs on its other trigger', async () => {
		const { runtime, ran } = form({
			actions: [
				probe('all', ['field_commit']),
				probe('either', [{ trigger: 'field_commit', fields: ['email'] }, 'form_change']),
			],
		});

		visit(runtime, 'name', 'Ada');
		await vi.waitFor(() => expect(ran('all')).toHaveLength(1));
		await vi.waitFor(() => expect(ran('either')).toHaveLength(1));

		expect(ran('either').map((run) => run.trigger)).toEqual(['form_change']);
	});

	describe('with a debounce', () => {
		beforeEach(() => {
			vi.useFakeTimers();
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		test('An unrelated edit does not reset a debounce', async () => {
			const { runtime, ran } = form({
				actions: [probe('save', [{ trigger: 'form_change', fields: ['email'], debounce: 300 }])],
			});

			runtime.container.setValue('email', 'x@y.z');
			await vi.advanceTimersByTimeAsync(200);
			runtime.container.setValue('name', 'Ada');
			await vi.advanceTimersByTimeAsync(99);
			expect(ran('save')).toHaveLength(0);
			await vi.advanceTimersByTimeAsync(1);

			expect(ran('save')).toHaveLength(1);
			expect(ran('save')[0]?.changed).toEqual(['email']);
		});

		test('an unrelated edit does not replace the run that matched', async () => {
			const { runtime, ran } = form({
				actions: [probe('save', [{ trigger: 'form_change', fields: ['email'], debounce: 300 }])],
			});

			runtime.container.setValue('email', 'x@y.z');
			runtime.container.setValue('name', 'Ada');
			await vi.advanceTimersByTimeAsync(300);

			expect(ran('save').map((run) => run.changed)).toEqual([['email']]);
		});
	});
});

describe('validity', () => {
	test('An entry waits for a pending async rule', async () => {
		const { runtime, ran, gate } = form({
			actions: [probe('save', [{ trigger: 'field_commit', validity: 'valid' }])],
		});

		visit(runtime, 'username', 'ada');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
		await tick();
		expect(ran('save')).toHaveLength(0);

		gate.settle(true);
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));

		expect(ran('save')[0]?.field).toMatchObject({ path: 'username', value: 'ada', valid: true });
	});

	test('An invalid value is not saved', async () => {
		const { runtime, ran } = form({
			actions: [
				probe('save', [{ trigger: 'field_commit', validity: 'valid' }]),
				probe('track', ['field_commit']),
			],
		});

		visit(runtime, 'email', '');
		await vi.waitFor(() => expect(ran('track')).toHaveLength(1));
		await tick();

		expect(ran('save')).toHaveLength(0);
		expect(ran('track')[0]?.field?.valid).toBe(false);
	});

	test('validity invalid runs the entry for an invalid value only', async () => {
		const { runtime, ran } = form({
			actions: [probe('report', [{ trigger: 'field_commit', validity: 'invalid' }])],
		});

		visit(runtime, 'name', 'Ada');
		visit(runtime, 'email', '');
		await vi.waitFor(() => expect(ran('report')).toHaveLength(1));
		await tick();

		expect(ran('report').map((run) => run.field)).toEqual([
			expect.objectContaining({ path: 'email', value: '', valid: false }),
		]);
	});

	test('a commit whose value was replaced before its check is judged for neither validity, and says it is not valid', async () => {
		const { runtime, ran } = form({
			actions: [
				probe('valid', [{ trigger: 'field_commit', validity: 'valid' }]),
				probe('invalid', [{ trigger: 'field_commit', validity: 'invalid' }]),
				probe('track', ['field_commit']),
			],
		});
		runtime.container.subscribe(() => {
			const { touched, values } = runtime.container.getSnapshot();
			if (touched.email && values.email === '') runtime.container.setValue('email', 'x@y.z');
		});

		visit(runtime, 'email', '');
		await vi.waitFor(() => expect(ran('track')).toHaveLength(1));
		await tick();

		expect(ran('track')[0]?.field).toMatchObject({ path: 'email', value: '', valid: false });
		expect(ran('valid')).toHaveLength(0);
		expect(ran('invalid')).toHaveLength(0);
	});

	test('a rule that settles invalid after the wait does not run the entry', async () => {
		const { runtime, ran, gate } = form({
			actions: [probe('save', [{ trigger: 'field_commit', validity: 'valid' }])],
		});

		visit(runtime, 'username', 'ada');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
		gate.settle(false);
		await tick();

		expect(ran('save')).toHaveLength(0);
	});

	test('a newer commit of the same field supersedes the wait', async () => {
		const { runtime, ran, gate } = form({
			actions: [probe('save', [{ trigger: 'field_commit', validity: 'valid' }])],
		});

		visit(runtime, 'username', 'ada');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
		visit(runtime, 'username', 'grace');
		await vi.waitFor(() => expect(gate.waiting).toHaveLength(2));
		gate.settle(true);
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));
		await tick();

		expect(ran('save').map((run) => run.field?.value)).toEqual(['grace']);
	});

	describe('with a debounce', () => {
		beforeEach(() => {
			vi.useFakeTimers();
		});
		afterEach(() => {
			vi.useRealTimers();
		});

		test('a newer commit that is invalid ends the armed run of the value it replaced', async () => {
			const { runtime, ran } = form({
				actions: [probe('save', [{ trigger: 'field_commit', validity: 'valid', debounce: 300 }])],
			});

			visit(runtime, 'email', 'x@y.z');
			await vi.advanceTimersByTimeAsync(100);
			visit(runtime, 'email', '');
			await vi.advanceTimersByTimeAsync(500);

			expect(ran('save')).toHaveLength(0);
		});

		test('a newer commit ends the armed run of the value it replaces when it arrives, while its own check is pending', async () => {
			const { runtime, ran, gate } = form({
				actions: [probe('save', [{ trigger: 'field_commit', validity: 'valid', debounce: 300 }])],
			});

			visit(runtime, 'username', 'ada');
			await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
			gate.settle(true);
			await vi.advanceTimersByTimeAsync(100);
			visit(runtime, 'username', 'grace');
			await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
			await vi.advanceTimersByTimeAsync(500);
			expect(ran('save')).toHaveLength(0);
			gate.settle(false);
			await vi.advanceTimersByTimeAsync(500);

			expect(ran('save')).toHaveLength(0);
		});

		test('a newer commit that passes its check runs after the debounce, and the value it replaced does not', async () => {
			const { runtime, ran, gate } = form({
				actions: [probe('save', [{ trigger: 'field_commit', validity: 'valid', debounce: 300 }])],
			});

			visit(runtime, 'username', 'ada');
			await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
			gate.settle(true);
			await vi.advanceTimersByTimeAsync(100);
			visit(runtime, 'username', 'grace');
			await vi.waitFor(() => expect(gate.waiting).toHaveLength(1));
			gate.settle(true);
			await vi.advanceTimersByTimeAsync(500);

			expect(ran('save').map((run) => run.field?.value)).toEqual(['grace']);
		});

		test('a newer commit of another field leaves the armed run alone', async () => {
			const { runtime, ran } = form({
				actions: [probe('save', [{ trigger: 'field_commit', validity: 'valid', debounce: 300 }])],
			});

			visit(runtime, 'email', 'x@y.z');
			visit(runtime, 'name', 'Ada');
			await vi.advanceTimersByTimeAsync(300);

			expect(
				ran('save')
					.map((run) => run.field?.path)
					.sort((a, b) => String(a).localeCompare(String(b))),
			).toEqual(['email', 'name']);
		});
	});

	test('validity any, the default, runs for an invalid value too', async () => {
		const { runtime, ran } = form({
			actions: [probe('any', [{ trigger: 'field_commit', validity: 'any' }]), probe('plain', ['field_commit'])],
		});

		visit(runtime, 'email', '');
		await vi.waitFor(() => expect(ran('any')).toHaveLength(1));
		await vi.waitFor(() => expect(ran('plain')).toHaveLength(1));
	});

	test('combines with fields: only the entry of that field waits and runs', async () => {
		const { runtime, ran } = form({
			actions: [probe('save', [{ trigger: 'field_commit', fields: ['name'], validity: 'valid' }])],
		});

		visit(runtime, 'email', '');
		visit(runtime, 'name', 'Ada');
		await vi.waitFor(() => expect(ran('save')).toHaveLength(1));
		await tick();

		expect(ran('save').map((run) => run.field?.path)).toEqual(['name']);
	});
});
