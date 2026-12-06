import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { describe, expect, test, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import type { FormFieldEvent } from '@schema-engine/forms/state-container';
import { useFieldArray, useFormContext, useFormField } from '@/hooks/form-state';
import { createFormEngine } from '@schema-engine/forms';
import { ArrayElementRegistration } from '@/components/schema-engine/forms/inputs/form-array-elements.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { createFieldRegistry } from '@/hooks/form-state/field-registry';
import { ContainerHarness, createTestContainer } from '../utils/container-harness';
import { mouse } from '../../../../test-utils/pointer';

const engine = createFormEngine({ elements: [InputElementRegistration, ArrayElementRegistration] });

/** A field of two controls and a popup rendered in a portal, under one root that holds the field's `focusProps`. */
function Cluster({ onFocus, onBlur }: { onFocus?: () => void; onBlur?: () => void }) {
	const { focusProps, fieldProps } = useFormField(
		{ $type: 'input', name: 'topics', id: 'topics' },
		{ controlled: true, onFocus, onBlur },
	);
	return (
		<fieldset {...focusProps}>
			<legend>Topics</legend>
			<input aria-label="First" {...fieldProps} />
			<input aria-label="Second" />
			{createPortal(<button type="button">In the popup</button>, document.body)}
		</fieldset>
	);
}

/** A date of segments whose root takes no focus, as a date picker's group does: its `focus` hands focus to the first segment. */
function Segments() {
	const {
		focusProps,
		fieldProps: { ref },
	} = useFormField(
		{ $type: 'input', name: 'topics', id: 'topics' },
		{ controlled: true, focus: (root) => root.querySelector('input')?.focus() },
	);
	return (
		<fieldset ref={ref} {...focusProps}>
			<legend>Date</legend>
			<input aria-label="Day" />
			<input aria-label="Month" />
		</fieldset>
	);
}

/** A second field, so a test can move between two fields of the form. */
function Rival({ shown = true }: { shown?: boolean }) {
	const { focusProps, fieldProps } = useFormField(
		{ $type: 'input', name: 'rival', id: 'rival' },
		{ controlled: true },
	);
	return shown ? (
		<div {...focusProps}>
			<input aria-label="Rival" {...fieldProps} />
		</div>
	) : null;
}

function Outside() {
	return <input aria-label="Outside" />;
}

function FocusButtons() {
	const { setFocus } = useFormContext();
	return (
		<button type="button" onClick={() => setFocus('topics')}>
			Focus topics
		</button>
	);
}

/** Moves focus to the field `topics` from its mount effect, which runs before the form's. */
function FocusOnMount() {
	const { setFocus } = useFormContext();
	useEffect(() => setFocus('topics'), [setFocus]);
	return null;
}

/** A field whose control takes focus while it mounts. */
function AutoFocusedRival() {
	const { focusProps, fieldProps } = useFormField({ $type: 'input', name: 'rival', id: 'rival' });
	return (
		<div {...focusProps}>
			{/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the case under test */}
			<input aria-label="Rival" autoFocus {...fieldProps} />
		</div>
	);
}

function mount(children = <Cluster />) {
	const container = createTestContainer({
		defaults: { topics: [] },
		elements: [{ $type: 'input', name: 'topics', id: 'topics' }],
	});
	const focus = vi.spyOn(container, 'focus');
	const blur = vi.spyOn(container, 'blur');
	const events: FormFieldEvent[] = [];
	container.subscribeFieldEvents((event) => events.push(event));
	render(
		<ContainerHarness container={container}>
			{children}
			<FocusButtons />
			<Outside />
		</ContainerHarness>,
	);
	return { container, focus, blur, events };
}

const mountTwo = (rival = <Rival />) => {
	const container = createTestContainer({
		defaults: { topics: [], rival: '' },
		elements: [
			{ $type: 'input', name: 'topics', id: 'topics' },
			{ $type: 'input', name: 'rival', id: 'rival' },
		],
	});
	const order: string[] = [];
	container.subscribe(() => undefined);
	const focus = container.focus.bind(container);
	const blur = container.blur.bind(container);
	container.focus = (path, options) => (order.push(`focus ${path}`), focus(path, options));
	container.blur = (path) => (order.push(`blur ${path}`), blur(path));
	render(
		<ContainerHarness container={container}>
			<Cluster />
			{rival}
		</ContainerHarness>,
	);
	return order;
};

describe('useFormField focusProps', () => {
	test('moving between the controls of a field is neither a blur nor a second focus', async () => {
		const { focus, blur } = mount();

		await userEvent.click(screen.getByLabelText('First'));
		await userEvent.tab();
		expect(screen.getByLabelText('Second')).toHaveFocus();

		expect(focus).toHaveBeenCalledTimes(1);
		expect(blur).not.toHaveBeenCalled();
	});

	test('leaving the field is one blur', async () => {
		const { focus, blur } = mount();

		await userEvent.click(screen.getByLabelText('First'));
		await userEvent.tab();
		await userEvent.click(screen.getByLabelText('Outside'));

		expect(focus).toHaveBeenCalledTimes(1);
		expect(blur).toHaveBeenCalledTimes(1);
		expect(blur).toHaveBeenCalledWith('topics');
	});

	test('focus that moves into a popup the field renders in a portal stays inside, and leaving the popup is the blur', async () => {
		const { focus, blur } = mount();

		await userEvent.click(screen.getByLabelText('First'));
		await userEvent.click(screen.getByRole('button', { name: 'In the popup' }));
		expect(screen.getByRole('button', { name: 'In the popup' })).toHaveFocus();
		expect(blur).not.toHaveBeenCalled();

		await userEvent.click(screen.getByLabelText('Outside'));

		expect(focus).toHaveBeenCalledTimes(1);
		expect(blur).toHaveBeenCalledTimes(1);
	});

	test('focus that moves to an element another field owns is a blur', async () => {
		const { blur } = mount();

		await userEvent.click(screen.getByLabelText('First'));
		await userEvent.click(screen.getByRole('button', { name: 'Focus topics' }));

		expect(blur).toHaveBeenCalledTimes(1);
	});

	test('a blur is reported although the form never heard the focus, as when the control was focused before hydration', async () => {
		const { blur } = mount();
		const first = screen.getByLabelText('First');
		first.focus();
		blur.mockClear();

		await userEvent.click(screen.getByLabelText('Outside'));

		expect(blur).toHaveBeenCalledTimes(1);
	});

	test('tells the application once per visit, after the form', async () => {
		const onFocus = vi.fn();
		const onBlur = vi.fn();
		mount(<Cluster onFocus={onFocus} onBlur={onBlur} />);

		await userEvent.click(screen.getByLabelText('First'));
		await userEvent.tab();
		expect(onFocus).toHaveBeenCalledTimes(1);
		expect(onBlur).not.toHaveBeenCalled();

		await userEvent.click(screen.getByLabelText('Outside'));
		expect(onBlur).toHaveBeenCalledTimes(1);
	});
});

describe('moving from one field to another', () => {
	test.each(['pointer', 'keyboard'] as const)(
		'is the blur of the first before the focus of the second, by the %s',
		async (device) => {
			const order = mountTwo();

			await userEvent.click(screen.getByLabelText('First'));
			if (device === 'pointer') await userEvent.click(screen.getByLabelText('Rival'));
			else {
				for (let tabs = 0; tabs < 6 && document.activeElement !== screen.getByLabelText('Rival'); tabs += 1) {
					await userEvent.tab();
				}
			}

			expect(order).toEqual(['focus topics', 'blur topics', 'focus rival']);
		},
	);

	test('leaves a field whose focused element was removed when focus next reaches another field', async () => {
		const order = mountTwo(<Rival />);
		await userEvent.click(screen.getByLabelText('First'));
		screen.getByLabelText('First').remove();
		await userEvent.click(screen.getByLabelText('Rival'));

		expect(order).toEqual(['focus topics', 'blur topics', 'focus rival']);
	});
});

describe('the identity of focusProps', () => {
	test('is the same object on every render of the field, so a memoized widget below it is not re-rendered by it', async () => {
		const seen = new Set<unknown>();
		function Probe() {
			const { focusProps } = useFormField({ $type: 'input', name: 'topics', id: 'topics' }, { controlled: true });
			const [, rerender] = useState(0);
			seen.add(focusProps);
			return (
				<button type="button" onClick={() => rerender((count) => count + 1)}>
					Render again
				</button>
			);
		}
		mount(<Probe />);

		await userEvent.click(screen.getByRole('button', { name: 'Render again' }));
		await userEvent.click(screen.getByRole('button', { name: 'Render again' }));

		expect(seen.size).toBe(1);
	});
});

describe('the source of a focus', () => {
	test('is the user when the user moves into the field', async () => {
		const { events } = mount();

		await userEvent.click(screen.getByLabelText('First'));

		expect(events).toEqual([{ type: 'focus', path: 'topics', source: 'user' }]);
	});

	test('is the program when setFocus moves focus', async () => {
		const { events } = mount();

		await userEvent.click(screen.getByRole('button', { name: 'Focus topics' }));

		expect(events).toEqual([{ type: 'focus', path: 'topics', source: 'program' }]);
	});

	test('is the user again once the program has moved focus', async () => {
		const { events } = mount();

		await userEvent.click(screen.getByRole('button', { name: 'Focus topics' }));
		await userEvent.click(screen.getByLabelText('Outside'));
		await userEvent.click(screen.getByLabelText('Second'));
		await userEvent.click(screen.getByLabelText('First'));

		expect(events.map((event) => (event.type === 'focus' ? event.source : event.type))).toEqual([
			'program',
			'user',
		]);
	});

	test("is the program when setFocus moves focus through the field's own focus, into a root that takes none", async () => {
		const { events } = mount(<Segments />);

		await userEvent.click(screen.getByRole('button', { name: 'Focus topics' }));

		expect(screen.getByLabelText('Day')).toHaveFocus();
		expect(events).toEqual([{ type: 'focus', path: 'topics', source: 'program' }]);
	});

	test('is the program when a component sets focus in its mount effect, before the form listens', async () => {
		const { events } = mount(
			<>
				<Cluster />
				<FocusOnMount />
			</>,
		);

		expect(screen.getByLabelText('First')).toHaveFocus();
		expect(events).toEqual([{ type: 'focus', path: 'topics', source: 'program' }]);
	});

	test('a value typed in a visit is a commit when the user leaves', async () => {
		const { container, events } = mount();

		await userEvent.click(screen.getByLabelText('First'));
		container.setValue('topics', ['a']);
		await userEvent.click(screen.getByLabelText('Outside'));

		expect(events).toEqual([
			{ type: 'focus', path: 'topics', source: 'user' },
			{ type: 'commit', path: 'topics', value: ['a'], previous: [], source: 'user' },
		]);
	});
});

/** A row of a list, keyed by its row id, so its control stays while the row's path changes. */
function ContactRow({ path }: { path: string }) {
	const { fieldProps, focusProps } = useFormField({ $type: 'input', name: path, id: path }, { controlled: true });
	return (
		<div {...focusProps}>
			<input aria-label={path} {...fieldProps} />
		</div>
	);
}

function Contacts() {
	const { fields } = useFieldArray('contacts');
	return (
		<>
			{fields.map((field, index) => (
				<ContactRow key={field.id} path={`contacts.${index}.email`} />
			))}
		</>
	);
}

describe('a field whose row moved while the user was in it', () => {
	test("is left by its current path, so the blur and the commit are the survivor's", async () => {
		const container = createTestContainer({
			defaults: { contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] },
			elements: [
				engine.validateElement({
					$type: 'arrayElements',
					name: 'contacts',
					elements: [{ $type: 'input', name: 'email' }],
				}),
			],
		});
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		render(
			<ContainerHarness container={container}>
				<Contacts />
				<Outside />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('contacts.1.email'));
		await act(async () => container.fieldArray('contacts').remove(0));
		expect(screen.getByLabelText('contacts.0.email')).toHaveFocus();
		container.setValue('contacts.0.email', 'b@b.bb');
		await userEvent.click(screen.getByLabelText('Outside'));

		expect(events).toEqual([
			{ type: 'focus', path: 'contacts.1.email', source: 'user' },
			{ type: 'commit', path: 'contacts.0.email', value: 'b@b.bb', previous: 'b@b.b', source: 'user' },
		]);
		expect(container.getSnapshot().touched).toEqual({ 'contacts.0.email': true });
	});

	test('is left by the path its row has when it blurs before React commits the move', async () => {
		const container = createTestContainer({
			defaults: { contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] },
			elements: [
				engine.validateElement({
					$type: 'arrayElements',
					name: 'contacts',
					elements: [{ $type: 'input', name: 'email' }],
				}),
			],
		});
		const blur = vi.spyOn(container, 'blur');
		render(
			<ContainerHarness container={container}>
				<Contacts />
				<Outside />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('contacts.0.email'));
		await act(async () => {
			container.fieldArray('contacts').move(0, 1);
			screen.getByLabelText('Outside').focus();
		});

		expect(blur.mock.calls).toEqual([['contacts.1.email']]);
		expect(container.getFocusedPath()).toBeUndefined();
		expect(container.getSnapshot().touched).toEqual({ 'contacts.1.email': true });
	});
});

/** A row with a part that cannot take focus, which the browser takes focus off the row's control to press. */
function PressableRow({ path }: { path: string }) {
	const { fieldProps, focusProps, value, onChange } = useFormField(
		{ $type: 'input', name: path, id: path },
		{ controlled: true },
	);
	return (
		<div {...focusProps}>
			<input
				aria-label={path}
				type="email"
				{...fieldProps}
				value={String(value ?? '')}
				onChange={(event) => onChange(event.target.value)}
			/>
			<span>{`Note of ${path}`}</span>
		</div>
	);
}

/** Enters the row at `contacts.0.email` and presses the part of it that cannot take focus, so its leave is held back. */
async function holdFirstRow(blur: { mock: { calls: unknown[] } }) {
	await userEvent.click(screen.getByLabelText('contacts.0.email'));
	await mouse('mousePressed', screen.getByText('Note of contacts.0.email'));
	await expect.poll(() => document.activeElement).toBe(document.body);
	expect(blur.mock.calls, 'the press holds the leave back').toEqual([]);
}

describe('a press inside a field that has held back its leave while its row moved', () => {
	function mountContacts(emails = ['a@a.a', 'b@b.b']) {
		const container = createTestContainer({
			defaults: { contacts: emails.map((email) => ({ email })) },
			elements: [
				engine.validateElement({
					$type: 'arrayElements',
					name: 'contacts',
					elements: [{ $type: 'input', name: 'email' }],
				}),
			],
		});
		function PressableContacts() {
			const { fields } = useFieldArray('contacts');
			return fields.map((field, index) => <PressableRow key={field.id} path={`contacts.${index}.email`} />);
		}
		render(
			<ContainerHarness container={container}>
				<PressableContacts />
				<button type="button">Elsewhere</button>
			</ContainerHarness>,
		);
		const focus = vi.spyOn(container, 'focus');
		const blur = vi.spyOn(container, 'blur');
		const heard = () =>
			[
				...focus.mock.calls.map(([path], index) => ({
					at: focus.mock.invocationCallOrder[index],
					call: `focus ${path}`,
				})),
				...blur.mock.calls.map(([path], index) => ({
					at: blur.mock.invocationCallOrder[index],
					call: `blur ${path}`,
				})),
			]
				.toSorted((first, second) => (first.at ?? 0) - (second.at ?? 0))
				.map(({ call }) => call);
		return { container, blur, heard };
	}

	test.each([
		['the next key', () => userEvent.keyboard('a')],
		[
			'a focus elsewhere before the press ends',
			async () => {
				await act(async () => screen.getByRole('button', { name: 'Elsewhere' }).focus());
			},
		],
	])('leaves the field at the path its row has when the press settles at %s', async (_name, settle) => {
		const { container, blur } = mountContacts();

		await holdFirstRow(blur);
		await act(async () => container.fieldArray('contacts').move(0, 1));
		await settle();

		await expect.poll(() => blur.mock.calls).toEqual([['contacts.1.email']]);
		expect(container.getFocusedPath()).toBeUndefined();
		await mouse('mouseReleased', document.body);
	});

	test('is left at the path its row has, and the row now at its old path is entered, when focus moves to that row', async () => {
		const { container, blur, heard } = mountContacts();
		const held = screen.getByLabelText('contacts.0.email');
		await holdFirstRow(blur);
		await act(async () => container.fieldArray('contacts').move(0, 1));
		const other = screen.getByLabelText('contacts.0.email');
		expect(other, 'the other row took the old path of the held row').not.toBe(held);

		await act(async () => other.focus());

		expect(heard()).toEqual(['focus contacts.0.email', 'blur contacts.1.email', 'focus contacts.0.email']);
		expect(container.getFocusedPath()).toBe('contacts.0.email');
		await mouse('mouseReleased', document.body);
	});

	test('reports the native validity of its own control when it is left before React moves the rows, not that of the row at its new path', async () => {
		const { container, blur } = mountContacts(['a@a.a', 'not an address']);
		const reported = vi.spyOn(container, 'reportNative');
		const atCommit: unknown[] = [];
		container.subscribeFieldEvents((event) => {
			if (event.type !== 'commit') return;
			const ofPath = reported.mock.calls.map(([facts]) => facts).filter((facts) => event.path in facts);
			atCommit.push(ofPath.at(-1)?.[event.path]);
		});
		await holdFirstRow(blur);
		const other = screen.getByLabelText('contacts.1.email');
		expect(other, 'the other row starts with a value its control finds invalid').toBeInvalid();

		await act(async () => {
			container.fieldArray('contacts').move(0, 1);
			container.setValue('contacts.1.email', 'a@a.aa');
			expect(screen.getByLabelText('contacts.1.email'), 'React has not moved the rows yet').toBe(other);
			screen.getByRole('button', { name: 'Elsewhere' }).focus();
		});

		expect(blur.mock.calls).toEqual([['contacts.1.email']]);
		expect(atCommit, 'the commit carries the fact of the control of its own row, which is valid').toEqual([null]);
		await mouse('mouseReleased', document.body);
	});
});

describe('a focus a field redirected before it settled', () => {
	test('is not closed by the native event of the field it left', async () => {
		const container = createTestContainer({
			defaults: { topics: [], rival: '' },
			elements: [
				{ $type: 'input', name: 'topics', id: 'topics' },
				{ $type: 'input', name: 'rival', id: 'rival' },
			],
		});
		const order: string[] = [];
		const focus = container.focus.bind(container);
		const blur = container.blur.bind(container);
		container.focus = (path, options) => (order.push(`focus ${path}`), focus(path, options));
		container.blur = (path) => (order.push(`blur ${path}`), blur(path));
		render(
			<ContainerHarness container={container}>
				<div
					onFocus={(event) => {
						if (event.target === screen.getByLabelText('First')) screen.getByLabelText('Rival').focus();
					}}
				>
					<Cluster />
				</div>
				<Rival />
				<Outside />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('First'));

		expect(screen.getByLabelText('Rival')).toHaveFocus();
		expect(order).toEqual(['blur topics', 'focus rival']);

		await userEvent.click(screen.getByLabelText('Outside'));
		expect(order).toEqual(['blur topics', 'focus rival', 'blur rival']);
	});
});

describe('a form that unmounts', () => {
	test('hears nothing more of focus, and tells no field of it', async () => {
		const onBlur = vi.fn();
		const container = createTestContainer({
			defaults: { topics: [] },
			elements: [{ $type: 'input', name: 'topics', id: 'topics' }],
		});
		const blur = vi.spyOn(container, 'blur');
		const view = render(
			<ContainerHarness container={container}>
				<Cluster onBlur={onBlur} />
			</ContainerHarness>,
		);
		const outside = document.createElement('input');
		document.body.append(outside);

		await userEvent.click(screen.getByLabelText('First'));
		view.unmount();
		outside.focus();

		expect(onBlur).not.toHaveBeenCalled();
		expect(blur).not.toHaveBeenCalled();
		outside.remove();
	});
});

describe('a field whose row a reset removed while the user was in it', () => {
	test('leaves nothing for the next field to blur, so the next field is entered', async () => {
		const container = createTestContainer({
			defaults: { contacts: [{ email: 'a@a.a' }], rival: '' },
			elements: [
				engine.validateElement({
					$type: 'arrayElements',
					name: 'contacts',
					elements: [{ $type: 'input', name: 'email' }],
				}),
				{ $type: 'input', name: 'rival', id: 'rival' },
			],
		});
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		render(
			<ContainerHarness container={container}>
				<Contacts />
				<Rival />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('contacts.0.email'));
		await act(async () => container.reset({ contacts: [], rival: '' }));
		await userEvent.click(screen.getByLabelText('Rival'));

		expect(events).toEqual([
			{ type: 'focus', path: 'contacts.0.email', source: 'user' },
			{ type: 'focus', path: 'rival', source: 'user' },
		]);
		expect(container.getSnapshot().touched).toEqual({});
	});

	test('and one whose row code removed leaves the registry no old path to blur when the next field is entered', async () => {
		const container = createTestContainer({
			defaults: { contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }], rival: '' },
			elements: [
				engine.validateElement({
					$type: 'arrayElements',
					name: 'contacts',
					elements: [{ $type: 'input', name: 'email' }],
				}),
				{ $type: 'input', name: 'rival', id: 'rival' },
			],
		});
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		render(
			<ContainerHarness container={container}>
				<Contacts />
				<Rival />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('contacts.0.email'));
		await act(async () => container.fieldArray('contacts').remove(0));
		await userEvent.click(screen.getByLabelText('Rival'));

		expect(events).toEqual([
			{ type: 'focus', path: 'contacts.0.email', source: 'user' },
			{ type: 'focus', path: 'rival', source: 'user' },
		]);
		expect(container.getSnapshot().touched).toEqual({});
	});
});

describe('a field that takes focus while the form mounts', () => {
	function AutoFocused() {
		const { focusProps, fieldProps } = useFormField({ $type: 'input', name: 'rival', id: 'rival' });
		return (
			<div {...focusProps}>
				{/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the case under test */}
				<input aria-label="Rival" autoFocus {...fieldProps} />
			</div>
		);
	}

	test('is the visit that began with the mount, so leaving it edited publishes its commit', async () => {
		const container = createTestContainer({
			defaults: { rival: '' },
			elements: [{ $type: 'input', name: 'rival', id: 'rival' }],
		});
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		render(
			<ContainerHarness container={container}>
				<AutoFocused />
				<Outside />
			</ContainerHarness>,
		);
		expect(screen.getByLabelText('Rival')).toHaveFocus();
		expect(events).toEqual([{ type: 'focus', path: 'rival', source: 'user' }]);

		await userEvent.keyboard('x');
		await userEvent.click(screen.getByLabelText('Outside'));

		expect(events).toEqual([
			{ type: 'focus', path: 'rival', source: 'user' },
			{ type: 'commit', path: 'rival', value: 'x', previous: '', source: 'user' },
		]);
		expect(container.getSnapshot().touched).toEqual({ rival: true });
	});
});

describe('an application that moves focus while it hears a field was left', () => {
	test('is the owner of that move: the field focus was moving to is not entered', async () => {
		const container = createTestContainer({
			defaults: { topics: [], rival: '' },
			elements: [
				{ $type: 'input', name: 'topics', id: 'topics' },
				{ $type: 'input', name: 'rival', id: 'rival' },
			],
		});
		const focus = vi.spyOn(container, 'focus');
		const blur = vi.spyOn(container, 'blur');
		render(
			<ContainerHarness container={container}>
				<Cluster onBlur={() => screen.getByLabelText('Outside').focus()} />
				<Rival />
				<Outside />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('First'));
		await userEvent.click(screen.getByLabelText('Rival'));

		expect(screen.getByLabelText('Outside')).toHaveFocus();
		expect(focus.mock.calls.map(([path]) => path)).toEqual(['topics']);
		expect(blur.mock.calls.map(([path]) => path)).toEqual(['topics']);
	});
});

describe('a field whose row a reset removed in the handler that moves focus on', () => {
	test('skips the blur of the removed row and enters the field focus moved to', async () => {
		const container = createTestContainer({
			defaults: { contacts: [{ email: 'a@a.a' }], rival: '' },
			elements: [
				engine.validateElement({
					$type: 'arrayElements',
					name: 'contacts',
					elements: [{ $type: 'input', name: 'email' }],
				}),
				{ $type: 'input', name: 'rival', id: 'rival' },
			],
		});
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		function ResetThenFocus() {
			const { setFocus } = useFormContext();
			return (
				<button
					type="button"
					onClick={() => {
						container.reset({ contacts: [], rival: '' });
						setFocus('rival');
					}}
				>
					Reset then focus
				</button>
			);
		}
		render(
			<ContainerHarness container={container}>
				<Contacts />
				<Rival />
				<ResetThenFocus />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('contacts.0.email'));
		await act(async () => screen.getByRole('button', { name: 'Reset then focus' }).click());

		expect(screen.getByLabelText('Rival')).toHaveFocus();
		expect(events).toEqual([
			{ type: 'focus', path: 'contacts.0.email', source: 'user' },
			{ type: 'focus', path: 'rival', source: 'program' },
		]);
		expect(container.getFocusedPath()).toBe('rival');
	});
});

describe('a field entered while the field left removes its row in its onBlur', () => {
	test('is discarded without a throw, since its row is gone although its input is still focused', async () => {
		const container = createTestContainer({
			defaults: { contacts: [{ email: 'a@a.a' }], name: '' },
			elements: [
				{ $type: 'input', name: 'name', id: 'name' },
				engine.validateElement({
					$type: 'arrayElements',
					name: 'contacts',
					elements: [{ $type: 'input', name: 'email' }],
				}),
			],
		});
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		function Name() {
			const { focusProps, fieldProps } = useFormField(
				{ $type: 'input', name: 'name', id: 'name' },
				{ controlled: true, onBlur: () => container.reset({ contacts: [], name: '' }) },
			);
			return (
				<div {...focusProps}>
					<input aria-label="Name" {...fieldProps} />
				</div>
			);
		}
		render(
			<ContainerHarness container={container}>
				<Name />
				<Contacts />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('Name'));
		await userEvent.click(screen.getByLabelText('contacts.0.email'));

		expect(events).toEqual([{ type: 'focus', path: 'name', source: 'user' }]);
		expect(container.getFocusedPath()).toBeUndefined();
	});
});

/** A field that spreads `focusProps` on a wrapper and `fieldProps` on its first control, with `autoFocus` on its second. */
function Wrapped({ onFocus }: { onFocus?: () => void }) {
	const { focusProps, fieldProps } = useFormField({ $type: 'input', name: 'rival', id: 'rival' }, { onFocus });
	return (
		<div {...focusProps}>
			<input aria-label="First" {...fieldProps} />
			{/* oxlint-disable-next-line jsx-a11y/no-autofocus -- the case under test */}
			<input aria-label="Second" autoFocus />
		</div>
	);
}

describe('a field that holds focus while the form mounts, through a control the field did not register', () => {
	test('is entered through the focusProps root that contains it', async () => {
		const container = createTestContainer({
			defaults: { rival: '' },
			elements: [{ $type: 'input', name: 'rival', id: 'rival' }],
		});
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		render(
			<ContainerHarness container={container}>
				<Wrapped />
				<Outside />
			</ContainerHarness>,
		);
		expect(screen.getByLabelText('Second')).toHaveFocus();
		expect(events).toEqual([{ type: 'focus', path: 'rival', source: 'user' }]);

		await userEvent.click(screen.getByLabelText('Outside'));
		expect(container.getSnapshot().touched).toEqual({ rival: true });
	});

	test('is entered once, and its onFocus runs once, when StrictMode runs the form effects twice', async () => {
		const onFocus = vi.fn();
		const container = createTestContainer({
			defaults: { rival: '' },
			elements: [{ $type: 'input', name: 'rival', id: 'rival' }],
		});
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		render(
			<StrictMode>
				<ContainerHarness container={container}>
					<Wrapped onFocus={onFocus} />
				</ContainerHarness>
			</StrictMode>,
		);

		expect(screen.getByLabelText('Second')).toHaveFocus();
		expect(events).toEqual([{ type: 'focus', path: 'rival', source: 'user' }]);
		expect(onFocus).toHaveBeenCalledTimes(1);
	});
});

describe('a window or tab focus loss', () => {
	const windowFocusLoss = (element: HTMLElement) =>
		element.dispatchEvent(new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: null }));
	const windowFocusReturn = (element: HTMLElement) =>
		element.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));

	test('is not a leave: tabbing away and back is one visit, with no blur and no second focus', async () => {
		const { focus, blur, events, container } = mount();
		await userEvent.click(screen.getByLabelText('First'));
		const first = screen.getByLabelText('First');

		windowFocusLoss(first);
		windowFocusReturn(first);

		expect(focus).toHaveBeenCalledTimes(1);
		expect(blur).not.toHaveBeenCalled();
		expect(container.getFocusedPath()).toBe('topics');

		container.setValue('topics', ['a']);
		await userEvent.click(screen.getByLabelText('Outside'));

		expect(events.map((event) => event.type)).toEqual(['focus', 'commit']);
	});

	test('is not a leave while the window is away, so the field is still the one the user is in', async () => {
		const { blur } = mount();
		await userEvent.click(screen.getByLabelText('First'));

		windowFocusLoss(screen.getByLabelText('First'));

		expect(blur).not.toHaveBeenCalled();
	});

	test('an element that blurs with nowhere to go, while another element is no longer the active one, is still a leave', async () => {
		const { blur } = mount();
		await userEvent.click(screen.getByLabelText('First'));

		screen.getByLabelText('First').blur();

		expect(blur).toHaveBeenCalledTimes(1);
	});
});

describe('a field named by a number', () => {
	function Year({ name }: { name: string }) {
		const { focusProps, fieldProps } = useFormField({ $type: 'input', name, id: 'year' }, { controlled: true });
		return (
			<div {...focusProps}>
				<input aria-label="Year" {...fieldProps} />
			</div>
		);
	}

	test.each([
		['2026', { '2026': '' }],
		['years.2026', { years: { '2026': '' } }],
	])('%s is an object key and not a row, so its visit begins and its commit is published', async (name, defaults) => {
		const container = createTestContainer({ defaults, elements: [{ $type: 'input', name, id: 'year' }] });
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		render(
			<ContainerHarness container={container}>
				<Year name={name} />
				<Outside />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('Year'));
		container.setValue(name, 'x');
		await userEvent.click(screen.getByLabelText('Outside'));

		expect(events).toEqual([
			{ type: 'focus', path: name, source: 'user' },
			{ type: 'commit', path: name, value: 'x', previous: '', source: 'user' },
		]);
	});
});

describe('a field that unmounts in the middle of a visit', () => {
	function Visited({ shown, field }: { shown: boolean; field: ReactNode }) {
		return shown ? field : null;
	}

	/** A controlled widget that renders its own input and never puts the field's `ref` on anything. */
	function Unwired() {
		const { focusProps, value, onChange } = useFormField(
			{ $type: 'input', name: 'rival', id: 'rival' },
			{ controlled: true },
		);
		return (
			<div {...focusProps}>
				<input
					aria-label="Rival"
					value={String(value ?? '')}
					onChange={(event) => onChange(event.target.value)}
				/>
			</div>
		);
	}

	function mountVisited(field: ReactNode = <Rival />) {
		const container = createTestContainer({
			defaults: { topics: [], rival: '' },
			elements: [
				{ $type: 'input', name: 'topics', id: 'topics' },
				{ $type: 'input', name: 'rival', id: 'rival' },
			],
		});
		const blur = vi.spyOn(container, 'blur');
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		const view = render(
			<ContainerHarness container={container}>
				<Visited shown field={field} />
			</ContainerHarness>,
		);
		const hide = () =>
			view.rerender(
				<ContainerHarness container={container}>
					<Visited shown={false} field={field} />
				</ContainerHarness>,
			);
		return { container, blur, events, hide };
	}

	test('tells the container it was left, so the container never keeps a visit on a field that is gone', async () => {
		const { container, blur, events, hide } = mountVisited();
		await userEvent.click(screen.getByLabelText('Rival'));
		container.setValue('rival', 'x');
		expect(container.getFocusedPath()).toBe('rival');

		await act(async () => hide());

		expect(container.getFocusedPath()).toBeUndefined();
		expect(blur).toHaveBeenCalledTimes(1);
		expect(blur).toHaveBeenCalledWith('rival');
		expect(events.map((event) => event.type)).toEqual(['focus', 'commit']);
	});

	test('is left although its widget never forwarded the ref, since the field is the focusProps root and not its controls', async () => {
		const { container, blur, events, hide } = mountVisited(<Unwired />);
		await userEvent.click(screen.getByLabelText('Rival'));
		container.setValue('rival', 'x');
		expect(container.getFocusedPath()).toBe('rival');

		await act(async () => hide());

		expect(container.getFocusedPath()).toBeUndefined();
		expect(blur).toHaveBeenCalledWith('rival');
		expect(events.map((event) => event.type)).toEqual(['focus', 'commit']);
	});

	test('says nothing for a field that was not in the visit', async () => {
		const { blur, hide } = mountVisited();

		await act(async () => hide());

		expect(blur).not.toHaveBeenCalled();
	});

	test('does not tell the container about a field the visit already left, nor a row it already dropped', async () => {
		const container = createTestContainer({
			defaults: { contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] },
			elements: [
				engine.validateElement({
					$type: 'arrayElements',
					name: 'contacts',
					elements: [{ $type: 'input', name: 'email' }],
				}),
			],
		});
		const blur = vi.spyOn(container, 'blur');
		render(
			<ContainerHarness container={container}>
				<Contacts />
				<Outside />
			</ContainerHarness>,
		);

		await userEvent.click(screen.getByLabelText('contacts.1.email'));
		await act(async () => container.fieldArray('contacts').remove(1));

		expect(container.getFocusedPath()).toBeUndefined();
		expect(blur).not.toHaveBeenCalled();
	});

	test('is left at the path its row has now, when the row moved after the visit began', async () => {
		const container = createTestContainer({
			defaults: { contacts: [{ email: 'a@a.a' }, { email: 'b@b.b' }] },
			elements: [
				engine.validateElement({
					$type: 'arrayElements',
					name: 'contacts',
					elements: [{ $type: 'input', name: 'email' }],
				}),
			],
		});
		const events: FormFieldEvent[] = [];
		container.subscribeFieldEvents((event) => events.push(event));
		const tree = (shown: boolean) => (
			<ContainerHarness container={container}>{shown ? <Contacts /> : null}</ContainerHarness>
		);
		const view = render(tree(true));

		await userEvent.click(screen.getByLabelText('contacts.1.email'));
		await act(async () => container.fieldArray('contacts').remove(0));
		container.setValue('contacts.0.email', 'b@b.bb');
		await act(async () => view.rerender(tree(false)));

		expect(container.getFocusedPath()).toBeUndefined();
		expect(events).toEqual([
			{ type: 'focus', path: 'contacts.1.email', source: 'user' },
			{ type: 'commit', path: 'contacts.0.email', value: 'b@b.bb', previous: 'b@b.b', source: 'user' },
		]);
	});

	test('reports the native validity of the value the user left, which the removal of its control would have withdrawn', async () => {
		const container = createTestContainer({
			defaults: { email: '' },
			elements: [{ $type: 'input', name: 'email', id: 'email' }],
		});
		const verdicts: Array<Promise<boolean>> = [];
		container.subscribeFieldEvents((event) => {
			if (event.type === 'commit') verdicts.push(container.checkValidity(['email']));
		});
		function Email() {
			const { focusProps, fieldProps } = useFormField({ $type: 'input', name: 'email', id: 'email' });
			return (
				<div {...focusProps}>
					<input aria-label="Email" type="email" {...fieldProps} />
				</div>
			);
		}
		const tree = (shown: boolean) => (
			<ContainerHarness container={container}>{shown ? <Email /> : null}</ContainerHarness>
		);
		const view = render(tree(true));

		await userEvent.type(screen.getByLabelText('Email'), 'not an address');
		await act(async () => view.rerender(tree(false)));

		expect(verdicts).toHaveLength(1);
		await expect(verdicts[0]).resolves.toBe(false);
		expect(container.getSnapshot().values.email).toBe('not an address');
	});

	test('is left as a field that is gone when another field takes focus in the commit that removed it: its native validity is reported and its application is not told', async () => {
		const container = createTestContainer({
			defaults: { email: '', rival: '' },
			elements: [
				{ $type: 'input', name: 'email', id: 'email' },
				{ $type: 'input', name: 'rival', id: 'rival' },
			],
		});
		const onBlur = vi.fn();
		const verdicts: Array<Promise<boolean>> = [];
		container.subscribeFieldEvents((event) => {
			if (event.type === 'commit') verdicts.push(container.checkValidity(['email']));
		});
		function Email() {
			const { focusProps, fieldProps } = useFormField({ $type: 'input', name: 'email', id: 'email' }, { onBlur });
			return (
				<div {...focusProps}>
					<input aria-label="Email" type="email" {...fieldProps} />
				</div>
			);
		}
		const tree = (email: boolean) => (
			<ContainerHarness container={container}>{email ? <Email /> : <AutoFocusedRival />}</ContainerHarness>
		);
		const view = render(tree(true));

		await userEvent.type(screen.getByLabelText('Email'), 'not an address');
		await act(async () => view.rerender(tree(false)));

		expect(screen.getByLabelText('Rival')).toHaveFocus();
		expect(container.getFocusedPath()).toBe('rival');
		expect(onBlur).not.toHaveBeenCalled();
		expect(verdicts).toHaveLength(1);
		await expect(verdicts[0]).resolves.toBe(false);
	});

	test('is not a leave when the field mounts again in the commit that unmounted it, as StrictMode and a move with its row do, and is one when it does not', async () => {
		const container = createTestContainer({
			defaults: { rival: '' },
			elements: [{ $type: 'input', name: 'rival', id: 'rival' }],
		});
		const blur = vi.spyOn(container, 'blur');
		const fields = createFieldRegistry(container);
		const listener = {
			onFocus: () => undefined,
			onBlur: () => undefined,
			focus: (element: HTMLElement) => element.focus(),
		};
		const input = document.createElement('input');
		document.body.append(input);
		input.addEventListener('focusin', (event) => fields.claim('rival', event, listener));
		const stopListening = fields.mount(document);
		try {
			const unmount = fields.mountField(listener);
			input.focus();
			expect(container.getFocusedPath()).toBe('rival');

			unmount();
			const unmountAgain = fields.mountField(listener);
			await act(async () => undefined);
			expect(blur).not.toHaveBeenCalled();
			expect(container.getFocusedPath()).toBe('rival');

			unmountAgain();
			await act(async () => undefined);
			expect(blur).toHaveBeenCalledWith('rival');
			expect(container.getFocusedPath()).toBeUndefined();
		} finally {
			stopListening();
			input.remove();
		}
	});
});
