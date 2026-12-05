import { render } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { getByLabelText, getByText } from '@testing-library/dom';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { mouse } from '../../../../test-utils/pointer';
import { useFormStateContext, type FormStateContextValue } from '@/hooks/form-state/context';

const engine = createFormEngine({ elements: [InputElementRegistration] });
const config = engine.validateForm({
	id: 'label-press',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'text', name: 'text', label: 'Text' },
				{ $type: 'input', id: 'after', name: 'after', label: 'After' },
			],
		},
	],
});

let cleanups: Array<() => void> = [];
afterEach(() => {
	cleanups.forEach((cleanup) => cleanup());
	cleanups = [];
});

function mount() {
	const probed: Partial<FormStateContextValue> = {};
	function Probe() {
		Object.assign(probed, useFormStateContext());
		return null;
	}
	const view = render(
		<FormRenderer config={config} engine={engine}>
			<Probe />
		</FormRenderer>,
	);
	cleanups.push(view.unmount);
	if (!probed.container) throw new Error('The form did not mount.');
	const container = probed.container;
	const focus = vi.spyOn(container, 'focus');
	const blur = vi.spyOn(container, 'blur');
	const heard = (spy: { mock: { calls: unknown[][] } }, path: string) =>
		spy.mock.calls.filter(([called]) => called === path).length;
	return {
		field: getByLabelText(document.body, 'Text') as HTMLInputElement,
		after: getByLabelText(document.body, 'After') as HTMLInputElement,
		label: getByText(document.body, 'Text', { selector: 'label' }) as HTMLLabelElement,
		focused: (path: string) => heard(focus, path),
		blurred: (path: string) => heard(blur, path),
	};
}

/**
 * Presses `label` the way a finger does, with the gap a real tap can leave: the pointer events of the touch first, then one
 * task, then the mouse events the browser sends for the tap, which take focus off the label's control and give it back.
 *
 * @remarks
 * A real tap leaves that task only when the browser happens to schedule one before the mouse events (the double-tap wait of
 * a page with no mobile viewport), which a cold or loaded page does not do, so the events are dispatched in that order here.
 * The task is the one in which a leave held only until the `pointerup` is let go: a timer queued at the `pointerup` runs
 * before the task this waits for. The `focusout` is a real one, from moving focus to nothing, and the label's click is
 * activated by the browser, which focuses its control.
 */
async function touchLabel(label: HTMLLabelElement, control: HTMLElement): Promise<void> {
	const touch = { pointerType: 'touch', isPrimary: true, bubbles: true, composed: true, cancelable: true };
	label.dispatchEvent(new PointerEvent('pointerdown', touch));
	label.dispatchEvent(new PointerEvent('pointerup', touch));
	await nextTask();
	control.blur();
	expect(document.activeElement, 'the mouse events of the tap took focus off the control').toBe(document.body);
	label.click();
	await nextTask();
}

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve));

const settle = () =>
	new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

describe('pressing the label of the control the user is in', () => {
	test('a touch tap on the label is one visit, although a task runs between its pointerup and the focusout', async () => {
		const { field, after, label, focused, blurred } = mount();
		field.focus();
		expect(focused('text')).toBe(1);

		await touchLabel(label, field);
		expect(document.activeElement, 'the label gave focus back to its control').toBe(field);
		expect(blurred('text'), 'a tap that gives focus back is not a blur').toBe(0);
		expect(focused('text'), 'nor a second focus').toBe(1);

		await userEvent.tab();
		expect(document.activeElement).toBe(after);
		expect(blurred('text')).toBe(1);
		expect(focused('text')).toBe(1);
	});

	test('a press of the mouse with no click stays one visit until the next pointer press', async () => {
		const { field, after, label, focused, blurred } = mount();
		field.focus();

		await mouse('mousePressed', label);
		await expect
			.poll(() => document.activeElement, { message: 'the press took focus off the control' })
			.not.toBe(field);
		await settle();
		expect(blurred('text'), 'a press that has not ended yet is not a leave').toBe(0);

		await mouse('mousePressed', after);
		await expect.poll(() => blurred('text')).toBe(1);
		expect(focused('text')).toBe(1);
		await mouse('mouseReleased', after);
	});

	test.each([
		['key press', () => userEvent.keyboard('a')],
		['loss of the window focus', () => Promise.resolve(void window.dispatchEvent(new Event('blur')))],
	])('a press of the mouse with no click is settled by the next %s', async (_name, input) => {
		const { field, label, focused, blurred } = mount();
		field.focus();

		await mouse('mousePressed', label);
		await expect
			.poll(() => document.activeElement, { message: 'the press took focus off the control' })
			.not.toBe(field);
		await settle();
		expect(blurred('text')).toBe(0);

		await input();
		await expect.poll(() => blurred('text')).toBe(1);
		expect(focused('text')).toBe(1);
		await mouse('mouseReleased', label);
	});
});
