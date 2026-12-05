import { render } from '@testing-library/react';
import { cdp, userEvent } from 'vitest/browser';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { getByLabelText, getByText } from '@testing-library/dom';
import { createFormEngine } from '@schema-engine/forms';
import { FormRenderer } from '@/components/internals/form-renderer';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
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
		label: getByText(document.body, 'Text', { selector: 'label' }),
		focused: (path: string) => heard(focus, path),
		blurred: (path: string) => heard(blur, path),
	};
}

/**
 * The centre of `element` in the coordinates of the page the browser runs the test frame in, which is where a real input event lands.
 *
 * @remarks The test runs in an iframe of the page the provider drives, so the frame's offset and scale are applied.
 */
function pagePoint(element: Element): { x: number; y: number } {
	const rect = element.getBoundingClientRect();
	const frame = window.frameElement;
	const scale = frame ? frame.getBoundingClientRect().width / window.innerWidth : 1;
	let x = 0;
	let y = 0;
	for (let current: Window = window; current !== current.parent; current = current.parent) {
		const box = (current.frameElement as Element).getBoundingClientRect();
		x += box.left;
		y += box.top;
	}
	return { x: x + (rect.left + rect.width / 2) * scale, y: y + (rect.top + rect.height / 2) * scale };
}

/**
 * Turns the page into one a finger touches, with no mobile viewport.
 *
 * @remarks
 * A page with no mobile viewport makes the browser wait out a double tap before it sends the mouse events a tap ends
 * in, so the `pointerup` of a tap is followed by a task of its own before `mousedown` takes focus off the label's
 * control and `click` gives it back. That is the gap in which a leave held only until the `pointerup` is let go. The
 * browser opens the gap from the second tap on, so one tap on the empty page is made first.
 */
async function useTouch(): Promise<void> {
	const session = cdp();
	await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
	await session.send('Emulation.setDeviceMetricsOverride', {
		width: 1280,
		height: 800,
		deviceScaleFactor: 1,
		mobile: true,
	});
	cleanups.push(() => {
		void session.send('Emulation.clearDeviceMetricsOverride');
		void session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
	});
	await settle();
	await tap(document.body);
}

/**
 * Taps `element` and resolves once the tap is over: its `click` has been handled and one task has run after it.
 *
 * @remarks
 * The browser sends the mouse events of a tap after the command that sent the tap has resolved, and how long after
 * depends on the machine, so a test cannot read the form until the tap's own `click` has come. The listener is added
 * after the registry's, so the task it waits is queued after the one the registry settles the press in.
 */
async function tap(element: Element): Promise<void> {
	const clicked = new Promise<void>((resolve) =>
		document.addEventListener('click', () => setTimeout(resolve), { capture: true, once: true }),
	);
	await cdp().send('Input.synthesizeTapGesture', { ...pagePoint(element), gestureSourceType: 'touch' });
	await clicked;
}

async function mouse(type: 'mousePressed' | 'mouseReleased', element: Element): Promise<void> {
	await cdp().send('Input.dispatchMouseEvent', {
		type,
		...pagePoint(element),
		button: 'left',
		clickCount: 1,
	});
}

const settle = () =>
	new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

describe('pressing the label of the control the user is in', () => {
	test('a touch tap on the label is one visit', async () => {
		const { field, after, label, focused, blurred } = mount();
		await useTouch();
		field.focus();
		expect(focused('text')).toBe(1);

		await tap(label);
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
