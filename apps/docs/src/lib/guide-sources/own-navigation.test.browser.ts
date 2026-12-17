import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createFormRuntime } from '@schema-engine/forms';
import { actions, engineWithNavigation } from './own-navigation';

const stops: Array<() => void> = [];

afterEach(() => {
	for (const stop of stops.splice(0)) stop();
	document.body.replaceChildren();
});

const checkout = {
	id: 'checkout',
	steps: [
		{ id: 'contact', title: 'Contact', elements: [{ $type: 'input', id: 'email', name: 'email' }] },
		{ id: 'payment', title: 'Payment', elements: [{ $type: 'input', id: 'card', name: 'card' }] },
	],
};

const press = (label: string) =>
	userEvent.click([...document.querySelectorAll('button')].find((button) => button.textContent === label)!);

test('the bound recipe is the default wizard recipe, so a multi-step form gets its view and no warning', () => {
	const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
	try {
		const form = engineWithNavigation.validateForm(checkout);
		expect(form.view?.$type).toBe('bare-controls');
		expect(engineWithNavigation.recipes.get('bare-controls')?.render).toEqual({ actions });
		expect(warn).not.toHaveBeenCalled();
	} finally {
		warn.mockRestore();
	}
});

test('Previous, Next and Submit call the commands of the runtime, and only Submit on the last step submits', async () => {
	const onSubmit = vi.fn();
	const runtime = createFormRuntime({
		engine: engineWithNavigation,
		config: engineWithNavigation.validateForm(checkout),
		host: { focus: () => {} },
		onSubmit,
	});
	stops.push(runtime.mount());
	document.body.append(actions(runtime));
	const step = () => runtime.getSnapshot().current;

	expect(step()).toBe('contact');
	await press('Next');
	await expect.poll(step).toBe('payment');
	await press('Previous');
	await expect.poll(step).toBe('contact');
	await press('Submit');
	await expect.poll(step).toBe('payment');
	expect(onSubmit).not.toHaveBeenCalled();

	await press('Next');
	await expect.poll(() => runtime.getSnapshot().navigating).toBe(false);
	expect(step()).toBe('payment');
	expect(onSubmit).not.toHaveBeenCalled();

	await press('Submit');
	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
});
