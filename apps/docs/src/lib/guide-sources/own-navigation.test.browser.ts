import { afterEach, expect, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { createFormEngine, createFormRuntime } from '@schema-engine/forms';
import { defineFormRecipe } from '@schema-engine/forms/recipes';
import { bareControlsSpec } from '@schema-engine/forms/recipes/built-in';
import { textInput } from './engine';
import { actions, engineWithNavigation, mountNavigation } from './own-navigation';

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

const labelled = (label: string) =>
	[...document.querySelectorAll('button')].find((button) => button.textContent === label)!;

/** A runtime of the checkout form, with the navigation mounted as the renderer does: through the recipe of its `view`. */
function mountCheckout(onSubmit = vi.fn()) {
	const config = engineWithNavigation.validateForm(checkout);
	const runtime = createFormRuntime({ engine: engineWithNavigation, config, host: { focus: () => {} }, onSubmit });
	stops.push(runtime.mount());
	stops.push(mountNavigation(engineWithNavigation, config, runtime, document.body));
	return { runtime, onSubmit, step: () => runtime.getSnapshot().current };
}

test('the renderer mounts the navigation of the recipe that the form view names', () => {
	mountCheckout();

	expect(['Previous', 'Next', 'Submit'].map((label) => labelled(label)?.tagName)).toEqual([
		'BUTTON',
		'BUTTON',
		'BUTTON',
	]);
});

test('the navigation comes from the recipe the engine has registered, not from a fixed function', () => {
	const other = createFormEngine({
		elements: [textInput],
		recipes: [
			defineFormRecipe(bareControlsSpec, {
				actions: () => ({
					element: Object.assign(document.createElement('nav'), { id: 'other' }),
					stop: () => {},
				}),
			}),
		],
	});
	const config = other.validateForm(checkout);
	const runtime = createFormRuntime({ engine: other, config, host: { focus: () => {} } });

	stops.push(mountNavigation(other, config, runtime, document.body));

	expect(document.querySelector('nav#other')).not.toBeNull();
	expect(document.querySelectorAll('button')).toHaveLength(0);
});

test('a form whose view names no registered recipe fails loudly, and one with no view mounts nothing', () => {
	const runtime = createFormRuntime({
		engine: engineWithNavigation,
		config: engineWithNavigation.validateForm(checkout),
		host: { focus: () => {} },
	});

	expect(() =>
		mountNavigation(
			engineWithNavigation,
			{ ...engineWithNavigation.validateForm(checkout), view: { $type: 'missing' } },
			runtime,
			document.body,
		),
	).toThrow(/no such recipe/);
	const single = engineWithNavigation.validateForm({
		id: 'single',
		steps: [{ id: 'only', title: 'Only', elements: [{ $type: 'input', id: 'email', name: 'email' }] }],
	});
	const stop = mountNavigation(engineWithNavigation, single, runtime, document.body);
	expect(document.querySelectorAll('button')).toHaveLength(0);
	stop();
});

test('Previous is disabled on the first step and Next on the last, and Submit always works', async () => {
	const { step } = mountCheckout();

	expect(labelled('Previous')).toBeDisabled();
	expect(labelled('Next')).toBeEnabled();
	expect(labelled('Submit')).toBeEnabled();

	await press('Next');
	await expect.poll(step).toBe('payment');
	expect(labelled('Previous')).toBeEnabled();
	expect(labelled('Next')).toBeDisabled();
	expect(labelled('Submit')).toBeEnabled();

	await press('Previous');
	await expect.poll(step).toBe('contact');
	expect(labelled('Previous')).toBeDisabled();
	expect(labelled('Next')).toBeEnabled();
});

test('Previous, Next and Submit call the commands of the runtime, and only Submit on the last step submits', async () => {
	const { step, onSubmit, runtime } = mountCheckout();

	expect(step()).toBe('contact');
	await press('Next');
	await expect.poll(step).toBe('payment');
	await press('Previous');
	await expect.poll(step).toBe('contact');
	await press('Submit');
	await expect.poll(step).toBe('payment');
	expect(onSubmit).not.toHaveBeenCalled();

	await press('Submit');
	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	expect(runtime.getSnapshot().navigating).toBe(false);
});

test('stopping the navigation removes the buttons, their click handlers and its subscription to the runtime', async () => {
	const { runtime } = mountCheckout();
	const buttons = [...document.querySelectorAll('button')];

	for (const stop of stops.splice(0)) stop();

	expect(document.querySelectorAll('button')).toHaveLength(0);
	buttons[1]!.click();
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(runtime.getSnapshot().current).toBe('contact');
	expect(await runtime.next()).toBe('moved');
	expect(buttons[1]).toBeEnabled();
});

test('a second mount draws an independent bar, so stopping the first leaves the second working', async () => {
	const { runtime, step } = mountCheckout();
	const config = engineWithNavigation.validateForm(checkout);
	const second = document.createElement('section');
	document.body.append(second);
	const stopSecond = mountNavigation(engineWithNavigation, config, runtime, second);
	const firstBar = document.querySelector('body > div')!;
	expect(document.querySelectorAll('button')).toHaveLength(6);

	stops.shift()?.();
	stops.shift()?.();
	expect(firstBar.isConnected).toBe(false);
	await userEvent.click(second.querySelectorAll('button')[1]!);
	await expect.poll(step).toBe('payment');
	stopSecond();
});
