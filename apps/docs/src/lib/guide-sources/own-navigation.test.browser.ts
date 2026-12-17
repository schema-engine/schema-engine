import { afterEach, expect, test, vi } from 'vitest';
import { createFormRuntime, type FormRuntime } from '@schema-engine/forms';
import { actions, engineWithNavigation } from './own-navigation';

afterEach(() => {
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
	[...document.querySelectorAll('button')].find((button) => button.textContent === label)!.click();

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

test('Previous, Next and Submit call the commands of the runtime, and Submit acts as Next before the last step', async () => {
	const onSubmit = vi.fn();
	const runtime = createFormRuntime({
		engine: engineWithNavigation,
		config: engineWithNavigation.validateForm(checkout),
		host: { focus: () => {} },
		onSubmit,
	});
	runtime.mount();
	document.body.append(actions(runtime));
	const step = () => runtime.getSnapshot().current;

	expect(step()).toBe('contact');
	press('Next');
	await vi.waitFor(() => expect(step()).toBe('payment'));
	press('Previous');
	await vi.waitFor(() => expect(step()).toBe('contact'));
	press('Submit');
	await vi.waitFor(() => expect(step()).toBe('payment'));
	expect(onSubmit).not.toHaveBeenCalled();
	press('Submit');
	await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
});

test('each control calls its own command and no other', () => {
	const runtime = { back: vi.fn(), next: vi.fn(), submit: vi.fn() } as unknown as FormRuntime;
	document.body.append(actions(runtime));
	press('Previous');
	press('Next');
	press('Submit');
	expect([runtime.back, runtime.next, runtime.submit].map((command) => vi.mocked(command).mock.calls.length)).toEqual(
		[1, 1, 1],
	);
});
