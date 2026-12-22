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
import { getByRole, getByText } from '@testing-library/dom';
import { userEvent } from 'vitest/browser';
import { mouse } from './pointer';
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

/**
 * Where a renderer's markup is not the table's: the elements it lacks, and what it enters and does inside in place.
 *
 * @remarks `instead` names an element by its case name and replaces only the parts it gives, so the rest of the
 * case still runs the same for every renderer. A renderer lists an element it lacks in `lacks`, never as a pass.
 */
export interface FieldFocusAdaptation {
	/** Case names of the elements the renderer does not have. */
	readonly lacks?: readonly string[];
	readonly instead?: Readonly<Record<string, Partial<Pick<FieldFocusCase, 'target' | 'inside' | 'labelRefocuses'>>>>;
}

/** How a renderer mounts a form config into `document.body`. */
export type MountFocusForm = (config: Record<string, unknown>) => Promise<MountedFocusForm>;

const before = { $type: 'input', id: 'before', name: 'before', label: 'Before' };
const after = { $type: 'input', id: 'after', name: 'after', label: 'After' };

const formOf = (element: FieldFocusCase['element']) => ({
	id: 'field-focus',
	steps: [{ id: 'main', title: 'Main', elements: [before, element, after] }],
});

const find = (target: FieldFocusTarget): HTMLElement =>
	'text' in target
		? getByText(document.body, target.text, { exact: true })
		: getByRole(document.body, target.role, { name: target.name, hidden: false });

async function perform(action: FieldFocusAction): Promise<void> {
	if ('click' in action) await userEvent.click(find(action.click));
	else await userEvent.keyboard(action.press.length > 1 ? `{${action.press}}` : action.press);
	await animationsDone();
}

/** Waits for what a press animates, such as a popup that gives its focus back only once it has left. */
async function animationsDone(): Promise<void> {
	const finite = document
		.getAnimations()
		.filter((animation) => animation.effect?.getTiming().iterations !== Infinity);
	await Promise.allSettled(finite.map((animation) => animation.finished));
}

/**
 * How a case is run: entered with the keyboard or the pointer, and, for `label`, entered with the keyboard and then
 * pressed by its label.
 *
 * @remarks The label case enters by keyboard so that no popup the pointer press would open covers the label. The `unbound-label` case enters by keyboard and presses a label that focuses nothing, which is a leave once the press settles. The `press` case enters by keyboard, presses a second control of the field and has it give its focus up before the press ends.
 */
type Device = 'keyboard' | 'pointer' | 'label' | 'press' | 'unbound-label';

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

	if (device !== 'pointer') {
		find({ role: 'textbox', name: 'Before' }).focus();
		await userEvent.tab();
	} else {
		/* A control may show only once its library has measured it, as a Base UI slider's thumb does. */
		await userEvent.click(await vi.waitFor(() => find(behaviour.target)));
	}
	expect(heard(focus), 'one focus on entering').toBe(1);
	expect(heard(blur), 'no blur on entering').toBe(0);

	if (device === 'press') {
		const entered = document.activeElement;
		const pressed = document.createElement('button');
		pressed.type = 'button';
		pressed.textContent = 'Another control';
		entered?.after(pressed);
		pressed.addEventListener('mouseup', () => pressed.blur());
		let blursAtClick: number | undefined;
		document.addEventListener('click', () => (blursAtClick ??= heard(blur)), { capture: true, once: true });
		await mouse('mousePressed', pressed);
		await expect
			.poll(() => document.activeElement, { message: 'the press moved focus to the second control' })
			.toBe(pressed);
		expect(heard(blur), 'no blur while the user moves between the controls of the field').toBe(0);
		await mouse('mouseReleased', pressed);
		await expect.poll(() => heard(blur), { message: 'the blur comes once the press settles' }).toBe(1);
		expect(blursAtClick, 'and not before the click, which the control gave its focus up before').toBe(0);
	}

	if (device === 'unbound-label') {
		const label = find({ text: String(behaviour.element.label) });
		await mouse('mousePressed', label);
		await expect
			.poll(() => document.activeElement, { message: 'the press took focus off the field' })
			.toBe(document.body);
		await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
		expect(heard(blur), 'no blur while the press lasts').toBe(0);
		await mouse('mouseReleased', label);
		await expect
			.poll(() => heard(blur), { message: 'a label that focuses nothing is a leave, once its click has settled' })
			.toBe(1);
	}

	const inside =
		device === 'press' || device === 'unbound-label'
			? []
			: device === 'label'
				? [{ click: { text: String(behaviour.element.label) } }]
				: behaviour.inside[device];
	for (const action of inside) {
		await perform(action);
		expect(heard(blur), 'no blur while the user is inside').toBe(0);
	}
	if (device === 'label') {
		await userEvent.keyboard('{Escape}');
		expect(heard(blur), 'no blur while the user closes what the label opened').toBe(0);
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
export function describeFieldFocusBehaviour(
	label: string,
	mount: MountFocusForm,
	adaptation: FieldFocusAdaptation = {},
): void {
	describe(`${label}: one focus and one blur per visit`, () => {
		const runs = fieldFocusBehaviour
			.filter((behaviour) => !adaptation.lacks?.includes(behaviour.name))
			.map((behaviour): FieldFocusCase => ({ ...behaviour, ...adaptation.instead?.[behaviour.name] }))
			.flatMap((behaviour) =>
				(['keyboard', 'pointer', 'label', 'unbound-label', 'press'] as const)
					.filter((device) => device !== 'label' || behaviour.labelRefocuses !== false)
					.filter((device) => device !== 'unbound-label' || behaviour.labelRefocuses === false)
					.filter((device) => device !== 'press' || behaviour.pressesAnotherControl === true)
					.map(
						(device) =>
							[
								device === 'label'
									? `${behaviour.name} then a press of its label`
									: device === 'unbound-label'
										? `${behaviour.name} then a press of its label, which focuses nothing`
										: device === 'press'
											? `${behaviour.name} then a press of another control that gives its focus up`
											: `${behaviour.name} by ${device}`,
								behaviour,
								device,
							] as const,
					),
			);

		test.each(runs)('%s', async (_name, behaviour, device) => {
			await visit(mount, behaviour, device);
		});
	});
}
