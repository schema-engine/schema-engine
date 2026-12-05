/**
 * Shared browser acceptance for the focus of a field: every renderer mounts each default element and checks that
 * the form hears one `focus` and one `blur` per visit, entered and left with the keyboard and with the pointer, and
that moving from one field to the next reports the blur of the first before the focus of the second.
 *
 * @remarks
 * The cases are data (`packages/forms/test/default-elements/field-focus-behaviour.ts`); this file is the one
 * driver, so a renderer cannot read a visit differently from the other. A renderer passes the way it mounts a form
 * and hands the driver the form's container, whose `focus` and `blur` the driver counts: that is what the form is
 * told, whatever the renderer's markup.
 */
import { describe, expect, test, vi } from 'vitest';
import { getByRole } from '@testing-library/dom';
import { userEvent } from 'vitest/browser';
import type { FormStateContainer } from '../packages/forms/src/state-container/types';
import {
	fieldFocusBehaviour,
	type FieldFocusAction,
	type FieldFocusCase,
	type FieldFocusTarget,
} from '../packages/forms/test/default-elements/field-focus-behaviour';

/** A mounted form the driver can act on. */
export interface MountedFocusForm {
	/** The form's container, which the renderer reports its focus and blur to. */
	container: FormStateContainer;
	/** Unmounts the form, so a popup it rendered in a portal goes with it. */
	cleanup: () => void;
}

/** How a renderer mounts a form config into `document.body`. */
export type MountFocusForm = (config: Record<string, unknown>) => Promise<MountedFocusForm>;

const before = { $type: 'input', id: 'before', name: 'before', label: 'Before' };
const after = { $type: 'input', id: 'after', name: 'after', label: 'After' };

const formOf = (element: FieldFocusCase['element']) => ({
	id: 'field-focus',
	steps: [{ id: 'main', title: 'Main', elements: [before, element, after] }],
});

const find = ({ role, name }: FieldFocusTarget): HTMLElement => getByRole(document.body, role, { name, hidden: false });

async function perform(action: FieldFocusAction): Promise<void> {
	if ('click' in action) await userEvent.click(find(action.click));
	else await userEvent.keyboard(action.press.length > 1 ? `{${action.press}}` : action.press);
}

type Device = 'keyboard' | 'pointer';

async function visit(mount: MountFocusForm, behaviour: FieldFocusCase, device: Device): Promise<void> {
	const { container, cleanup } = await mount(formOf(behaviour.element));
	try {
		await visitMounted(container, behaviour, device);
	} finally {
		cleanup();
	}
}

async function visitMounted(container: FormStateContainer, behaviour: FieldFocusCase, device: Device): Promise<void> {
	const path = behaviour.element.name;
	const focus = vi.spyOn(container, 'focus');
	const blur = vi.spyOn(container, 'blur');
	const heard = (spy: typeof focus | typeof blur) => spy.mock.calls.filter(([called]) => called === path).length;
	const calls = (): string[] =>
		[
			...focus.mock.calls.map(
				([called], index) => [focus.mock.invocationCallOrder[index], `focus ${called}`] as const,
			),
			...blur.mock.calls.map(
				([called], index) => [blur.mock.invocationCallOrder[index], `blur ${called}`] as const,
			),
		]
			.toSorted(([first], [second]) => (first ?? 0) - (second ?? 0))
			.map(([, call]) => call);
	const afterField = find({ role: 'textbox', name: 'After' });

	if (device === 'keyboard') {
		find({ role: 'textbox', name: 'Before' }).focus();
		await userEvent.tab();
	} else {
		await userEvent.click(find(behaviour.target));
	}
	expect(heard(focus), 'one focus on entering').toBe(1);
	expect(heard(blur), 'no blur on entering').toBe(0);

	for (const action of behaviour.inside[device]) {
		await perform(action);
		expect(heard(blur), 'no blur while the user is inside').toBe(0);
	}
	expect(heard(focus), 'no second focus while the user is inside').toBe(1);

	if (device === 'keyboard') {
		for (let tabs = 0; tabs < 12 && document.activeElement !== afterField; tabs += 1) await userEvent.tab();
	} else {
		await userEvent.click(afterField);
	}
	expect(document.activeElement, 'focus left the field').toBe(afterField);
	expect(heard(focus), 'one focus in all').toBe(1);
	expect(heard(blur), 'one blur in all').toBe(1);
	expect(calls().slice(-3), 'the blur of a field comes before the focus of the next').toEqual([
		`focus ${path}`,
		`blur ${path}`,
		'focus after',
	]);
}

/**
 * Registers a test per default element and device, each mounting the element between two inputs and visiting it.
 *
 * @remarks `mount` is called once per test, into `document.body`, and its `cleanup` runs when the test ends.
 */
export function describeFieldFocusBehaviour(label: string, mount: MountFocusForm): void {
	describe(`${label}: one focus and one blur per visit`, () => {
		const runs = fieldFocusBehaviour.flatMap((behaviour) =>
			(['keyboard', 'pointer'] as const).map(
				(device) => [`${behaviour.name} by ${device}`, behaviour, device] as const,
			),
		);

		test.each(runs)('%s', async (_name, behaviour, device) => {
			await visit(mount, behaviour, device);
		});
	});
}
