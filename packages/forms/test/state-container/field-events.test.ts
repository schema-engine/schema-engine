import { describe, expect, test, vi } from 'vitest';
import { containerOptions } from '@/testing/form-state-container-conformance';
import { markNormalizedElementConfig } from '@/lib/normalized-form-config';
import type { ElementConfig } from '@/schemas/field-config';
import { createDefaultValidationRegistry } from '@/schemas/validation';
import { createFormStateContainer } from '@/state-container/create-form-state-container';
import type { FormFieldEvent, FormStateContainer } from '@/state-container/types';

const registry = createDefaultValidationRegistry();
const element = (config: Record<string, unknown>, containerKind?: 'array' | 'object') =>
	markNormalizedElementConfig(config as unknown as ElementConfig, containerKind);

function form(defaults: Record<string, unknown> = {}) {
	const container = createFormStateContainer(
		containerOptions({
			registry,
			elements: [
				element({ $type: 'input', name: 'email', rules: [{ $type: 'required' }] }),
				element({ $type: 'input', name: 'name' }),
				element({ $type: 'checkbox-group', name: 'topics' }),
				element(
					{ $type: 'arrayElements', name: 'contacts', elements: [{ $type: 'input', name: 'email' }] },
					'array',
				),
			],
			defaults: { email: 'a@b.c', name: 'Ada', topics: [], contacts: [{ email: 'x@y.z' }], ...defaults },
			validationMode: 'onBlur',
		}),
	);
	const events: FormFieldEvent[] = [];
	container.subscribeFieldEvents((event) => events.push(event));
	return { container, events };
}

const commits = (events: readonly FormFieldEvent[]) => events.filter((event) => event.type === 'commit');

describe('field events', () => {
	test('a blur with a changed value is a commit from the value at focus to the value now', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.setValue('email', 'a@b.co');
		container.blur('email');

		expect(events).toEqual([
			{ type: 'focus', path: 'email', source: 'user' },
			{ type: 'commit', path: 'email', value: 'a@b.co', previous: 'a@b.c', source: 'user' },
		]);
	});

	test('a blur without a change is not a commit', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.blur('email');

		expect(events).toEqual([{ type: 'focus', path: 'email', source: 'user' }]);
	});

	test('a value changed and put back during the visit is not a commit', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.setValue('email', 'x');
		container.setValue('email', 'a@b.c');
		container.blur('email');

		expect(commits(events)).toEqual([]);
	});

	test('a list that holds the same items again is no change', () => {
		const { container, events } = form({ topics: ['a'] });
		container.focus('topics', { source: 'user' });
		container.setValue('topics', ['a', 'b']);
		container.setValue('topics', ['a']);
		container.blur('topics');

		expect(commits(events)).toEqual([]);
	});

	test('a list that changed is a commit with both lists', () => {
		const { container, events } = form({ topics: ['a'] });
		container.focus('topics', { source: 'user' });
		container.setValue('topics', ['a', 'b']);
		container.blur('topics');

		expect(commits(events)).toEqual([
			{ type: 'commit', path: 'topics', value: ['a', 'b'], previous: ['a'], source: 'user' },
		]);
	});

	test('a focus the form moved itself carries the program as its source, on the commit too', () => {
		const { container, events } = form();
		container.focus('email', { source: 'program' });
		container.setValue('email', 'new');
		container.blur('email');

		expect(events).toEqual([
			{ type: 'focus', path: 'email', source: 'program' },
			{ type: 'commit', path: 'email', value: 'new', previous: 'a@b.c', source: 'program' },
		]);
	});

	test('a second focus of the focused path is the same visit', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.focus('email', { source: 'program' });
		container.setValue('email', 'new');
		container.blur('email');

		expect(events.map(({ type }) => type)).toEqual(['focus', 'commit']);
		expect(commits(events)[0]).toMatchObject({ source: 'user' });
	});

	test('writes outside a visit are never a focus or a commit', async () => {
		const { container, events } = form();
		container.setValue('email', 'typed in code');
		container.blur('email');
		container.fieldArray('contacts').append({ email: 'n@o.p' });
		container.reset();
		container.reset({ email: 'other', name: '', topics: [], contacts: [] });
		await container.validate();

		expect(events).toEqual([]);
	});

	test('a blur of a path that was not focused is no commit', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.setValue('name', 'Grace');
		container.blur('name');
		container.blur('email');

		expect(commits(events)).toEqual([]);
	});

	test('moving focus to another path ends the visit like a blur: touched, validated, then its commit', async () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.setValue('email', '');
		container.focus('name', { source: 'user' });

		expect(events.map(({ type, path }) => `${type} ${path}`)).toEqual([
			'focus email',
			'commit email',
			'focus name',
		]);
		expect(container.getSnapshot().touched).toEqual({ email: true });
		await vi.waitFor(() => expect(container.getSnapshot().errors.email).toBeDefined());
	});

	test('moving focus to another path without a change touches the path and publishes no commit', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.focus('name', { source: 'user' });

		expect(commits(events)).toEqual([]);
		expect(container.getSnapshot().touched).toEqual({ email: true });
	});

	test('a reset during a visit starts the visit over from the restored value', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.setValue('email', 'typed');
		container.reset();
		container.blur('email');
		expect(commits(events)).toEqual([]);

		container.focus('email', { source: 'user' });
		container.reset({ email: 'fresh', name: '', topics: [], contacts: [] });
		container.setValue('email', 'fresh!');
		container.blur('email');
		expect(commits(events)).toEqual([
			{ type: 'commit', path: 'email', value: 'fresh!', previous: 'fresh', source: 'user' },
		]);
	});

	test('a row operation during a visit does not make the visit a commit', () => {
		const { container, events } = form();
		container.focus('contacts', { source: 'user' });
		container.fieldArray('contacts').append({ email: 'n@o.p' });
		container.blur('contacts');

		expect(commits(events)).toEqual([]);
	});

	test('a row operation moves the open visit with its row, so a blur after removing an earlier row commits', () => {
		const { container, events } = form({ contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] });
		container.focus('contacts.1.email', { source: 'user' });
		container.fieldArray('contacts').remove(0);
		container.setValue('contacts.0.email', 'b@b.bb');
		container.blur('contacts.0.email');

		expect(commits(events)).toEqual([
			{ type: 'commit', path: 'contacts.0.email', value: 'b@b.bb', previous: 'b@b.b', source: 'user' },
		]);
	});

	test('a row operation that drops the row of the open visit ends the visit with no commit', () => {
		const { container, events } = form({ contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] });
		container.focus('contacts.1.email', { source: 'user' });
		container.fieldArray('contacts').remove(1);
		container.focus('name', { source: 'user' });

		expect(commits(events)).toEqual([]);
		expect(events.at(-1)).toEqual({ type: 'focus', path: 'name', source: 'user' });
	});

	test('the commit is published after the blur has marked the path touched', () => {
		const { container } = form();
		const touchedAtCommit: boolean[] = [];
		container.subscribeFieldEvents((event) => {
			if (event.type === 'commit') touchedAtCommit.push(container.getSnapshot().touched.email === true);
		});
		container.focus('email', { source: 'user' });
		container.setValue('email', 'x');
		container.blur('email');

		expect(touchedAtCommit).toEqual([true]);
	});

	test('a listener that is removed hears nothing more', () => {
		const { container } = form();
		const heard: FormFieldEvent[] = [];
		const stop = container.subscribeFieldEvents((event) => heard.push(event));
		container.focus('email', { source: 'user' });
		stop();
		container.blur('email');
		container.focus('name', { source: 'user' });

		expect(heard).toHaveLength(1);
	});

	test('a subscriber that moves focus while a row is removed finds the visit already over, so no field of a survivor is touched or committed', () => {
		const { container, events } = form({ contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }, { email: 'c@c.c' }] });
		container.focus('contacts.1.email', { source: 'user' });
		container.setValue('contacts.1.email', 'b@b.bb');
		const stop = container.subscribe(() => {
			stop();
			container.focus('name', { source: 'user' });
		});
		container.fieldArray('contacts').remove(1);

		expect(commits(events)).toEqual([]);
		expect(container.getSnapshot().touched).toEqual({});
		expect(events.at(-1)).toEqual({ type: 'focus', path: 'name', source: 'user' });
	});

	test('a subscriber that blurs while the form resets cannot publish the restored value as a commit', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.setValue('email', 'typed');
		const stop = container.subscribe(() => {
			stop();
			container.blur('email');
		});
		container.reset({ email: 'fresh', name: '', topics: [], contacts: [] });

		expect(commits(events)).toEqual([]);
	});

	test('a focus issued from a commit listener runs after the command, and the visit it opens is the open one', () => {
		const { container, events } = form();
		const stop = container.subscribeFieldEvents((event) => {
			if (event.type !== 'commit') return;
			stop();
			container.focus('topics', { source: 'program' });
		});
		container.focus('email', { source: 'user' });
		container.setValue('email', 'x');
		container.focus('name', { source: 'user' });
		container.setValue('topics', ['a']);
		container.blur('topics');

		expect(events.map(({ type, path }) => `${type} ${path}`)).toEqual([
			'focus email',
			'commit email',
			'focus name',
			'focus topics',
			'commit topics',
		]);
		expect(container.getSnapshot().touched).toEqual({ email: true, name: true, topics: true });
	});

	test('a row operation on another array leaves the open visit as it is', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.setValue('email', 'typed');
		container.fieldArray('contacts').append({ email: 'n@o.p' });
		container.blur('email');

		expect(commits(events)).toEqual([
			{ type: 'commit', path: 'email', value: 'typed', previous: 'a@b.c', source: 'user' },
		]);
	});

	test('a reset that removes the row of the open visit ends it, and nothing is written for the row afterwards', () => {
		const { container, events } = form({ contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] });
		container.focus('contacts.1.email', { source: 'user' });
		container.reset({ email: 'a', name: '', topics: [], contacts: [] });
		container.focus('name', { source: 'user' });

		expect(commits(events)).toEqual([]);
		expect(container.getSnapshot().touched).toEqual({});
	});

	test.each([
		['setValue', (container: FormStateContainer) => container.setValue('contacts', [{ email: 'a@a.a' }])],
		[
			'setValues',
			(container: FormStateContainer) => {
				container.setValues({ contacts: [{ email: 'a@a.a' }] });
			},
		],
		[
			'submit with values',
			(container: FormStateContainer) => {
				void container.submit({ values: { contacts: [{ email: 'a@a.a' }] } });
			},
		],
	])(
		'a %s that removes the row of the open visit ends it, and nothing is written for the row afterwards',
		(_, write) => {
			const { container, events } = form({ contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] });
			container.focus('contacts.1.email', { source: 'user' });
			write(container);

			expect(container.getFocusedPath()).toBeUndefined();
			container.focus('name', { source: 'user' });
			expect(commits(events)).toEqual([]);
			expect(container.getSnapshot().touched).toEqual({});
		},
	);

	test('a subscriber that resets when it sees the path touched cannot erase the commit the blur ends', () => {
		const { container, events } = form();
		container.focus('email', { source: 'user' });
		container.setValue('email', 'typed');
		const stop = container.subscribe(() => {
			if (container.getSnapshot().touched.email !== true) return;
			stop();
			container.reset({ email: 'fresh', name: '', topics: [], contacts: [] });
		});
		container.blur('email');

		expect(commits(events)).toEqual([
			{ type: 'commit', path: 'email', value: 'typed', previous: 'a@b.c', source: 'user' },
		]);
	});

	test('a focus queued by a field-event listener finds the row gone when a reset removed it, and opens no visit', () => {
		const { container, events } = form({ contacts: [{ email: 'a@a.a' }] });
		const stop = container.subscribeFieldEvents((event) => {
			if (event.type !== 'focus' || event.path !== 'name') return;
			stop();
			container.focus('contacts.0.email', { source: 'user' });
			container.reset({ email: 'a', name: '', topics: [], contacts: [] });
		});
		container.focus('name', { source: 'user' });
		container.focus('email', { source: 'user' });

		expect(events.map(({ type, path }) => `${type} ${path}`)).toEqual(['focus name', 'focus email']);
		expect(container.getSnapshot().touched).toEqual({ name: true });
	});

	test('a blur queued by a listener finds the row gone when a reset removed it, and does nothing', () => {
		const { container } = form({ contacts: [{ email: 'a@a.a' }] });
		container.focus('name', { source: 'user' });
		const stop = container.subscribe(() => {
			stop();
			container.blur('contacts.0.email');
			container.reset({ email: 'a', name: '', topics: [], contacts: [] });
		});
		container.setValue('name', 'Grace');

		expect(container.getSnapshot().touched).toEqual({});
	});

	test('a focus queued for a row that a row command then removed is discarded, not applied to the row that took its index', () => {
		const { container, events } = form({ contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] });
		const stop = container.subscribeFieldEvents((event) => {
			if (event.type !== 'focus' || event.path !== 'name') return;
			stop();
			container.focus('contacts.0.email', { source: 'user' });
			container.fieldArray('contacts').remove(0);
		});
		container.focus('name', { source: 'user' });
		container.blur('name');

		expect(events.map(({ type, path }) => `${type} ${path}`)).toEqual(['focus name']);
		expect(container.getSnapshot().touched).toEqual({ name: true });
	});

	test('a blur queued for a row that a row command then removed is discarded, not applied to the row that took its index', () => {
		const { container } = form({ contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] });
		container.focus('name', { source: 'user' });
		const stop = container.subscribe(() => {
			stop();
			container.blur('contacts.0.email');
			container.fieldArray('contacts').remove(0);
		});
		container.setValue('name', 'Grace');

		expect(container.getSnapshot().touched).toEqual({});
	});

	test('a focus queued for a row follows it when a row command moves the row', () => {
		const { container, events } = form({ contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] });
		const stop = container.subscribeFieldEvents((event) => {
			if (event.type !== 'focus' || event.path !== 'name') return;
			stop();
			container.focus('contacts.1.email', { source: 'user' });
			container.fieldArray('contacts').remove(0);
		});
		container.focus('name', { source: 'user' });

		expect(events.map(({ type, path }) => `${type} ${path}`)).toEqual(['focus name', 'focus contacts.0.email']);
	});

	test('a focus whose implicit blur of the previous field removes its row opens no visit on the missing row', () => {
		const { container, events } = form({ contacts: [{ email: 'a@a.a' }] });
		container.focus('name', { source: 'user' });
		const queue = container.subscribe(() => {
			queue();
			container.focus('contacts.0.email', { source: 'user' });
		});
		const clear = container.subscribe(() => {
			if (!container.getSnapshot().touched.name) return;
			clear();
			container.reset({ email: 'a', name: '', topics: [], contacts: [] });
		});
		container.setValue('name', 'Grace');

		expect(events.map(({ type, path }) => `${type} ${path}`)).toEqual(['focus name', 'commit name']);
		expect(container.getFocusedPath()).toBeUndefined();
	});

	test('refuses a path a field cannot have, as blur does', () => {
		const { container } = form();
		const asContainer: FormStateContainer = container;

		expect(() => asContainer.focus('__proto__', { source: 'user' })).toThrow(/focus/);
		expect(() => asContainer.focus('contacts.5.email', { source: 'user' })).toThrow(/contacts/);
	});
});
