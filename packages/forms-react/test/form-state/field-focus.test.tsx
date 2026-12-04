import { useState } from 'react';
import { createPortal } from 'react-dom';
import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import type { FormFieldEvent } from '@schema-engine/forms/state-container';
import { useFormContext, useFormField } from '@/hooks/form-state';
import { ContainerHarness, createTestContainer } from '../utils/container-harness';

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
