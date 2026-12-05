import { cdp } from 'vitest/browser';

/**
 * The centre of `element` in the coordinates of the page the browser runs the test frame in, which is where a real input event lands.
 *
 * @remarks The test runs in an iframe of the page the provider drives, so the frame's offset and scale are applied.
 */
export function pagePoint(element: Element): { x: number; y: number } {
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

/** Presses or releases the left mouse button over `element`, one half of a click, as a real device does. */
export async function mouse(type: 'mousePressed' | 'mouseReleased', element: Element): Promise<void> {
	await cdp().send('Input.dispatchMouseEvent', { type, ...pagePoint(element), button: 'left', clickCount: 1 });
}
