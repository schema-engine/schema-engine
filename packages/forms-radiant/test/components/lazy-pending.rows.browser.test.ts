import { createRoot } from '@ecopages/jsx/client';
import type { FormRuntime } from '@schema-engine/forms';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';
import { ArrayElementRegistration } from '@/elements/inputs/form-array-elements.registration';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { CardRecipe, WizardRecipe } from '@/recipes';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { fieldOf, flakyCombobox, holdNetwork, network, press } from './lazy-failure.support';

/**
 * Lazy fields that live in the rows of an array, whose paths move with the rows and which a render adds after the form
 * bound. The chunk never arrives, so every test releases it into a failure.
 */
const engine = createRadiantFormEngine({
	elements: [InputElementRegistration, ArrayElementRegistration, flakyCombobox, SubmitButtonElementRegistration],
	recipes: [CardRecipe, WizardRecipe],
});

const members = (defaultValue: string[], extra: Record<string, unknown> = {}) => ({
	$type: 'arrayElements',
	name: 'members',
	label: 'Members',
	defaultValue,
	elements: [
		{ $type: 'combobox', name: 'team', label: 'Team', options: [{ value: 'support', label: 'Support' }], ...extra },
	],
});

const single = (defaultValue: string[], extra: Record<string, unknown> = {}) => ({
	id: 'rows',
	steps: [
		{ id: 'main', title: 'Main', elements: [members(defaultValue, extra), { $type: 'submit', label: 'Send' }] },
	],
});

async function mount(config: object) {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	network.online = false;
	const release = holdNetwork();
	onTestFinished(() => release());
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	createRoot(root).render(FormRenderer({ config: engine.validateForm(config), engine }));
	await expect.poll(() => root.querySelector('rui-form')).toBeTruthy();
	const form = new FormController(root.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	let runtime: FormRuntime | undefined;
	onTestFinished(form.watchRuntime((next) => (runtime = next)));
	await expect.poll(() => runtime).toBeTruthy();
	return { root, form, runtime: () => runtime!, release };
}

const hostsOf = (root: Element) => [...root.querySelectorAll<HTMLElement>(COMBOBOX_TAG)];

test('rows a client render makes from default values are held, with no interaction at all', async () => {
	const { root, form, release } = await mount(single(['support', 'support']));
	await expect.poll(() => hostsOf(root).length).toBe(2);
	await new Promise((resolve) => setTimeout(resolve, 0));

	expect(hostsOf(root).map((host) => fieldOf(host).readOnly)).toEqual([true, true]);
	await expect(form.container!.checkValidity()).resolves.toBe(false);
	release();
});

test('removing the first row leaves the second row held, where the engine moved its fact', async () => {
	const { root, form, release } = await mount(single([]));
	form.container!.fieldArray('members').append('support');
	form.container!.fieldArray('members').append('support');
	await expect.poll(() => hostsOf(root).length).toBe(2);
	press(root);
	await expect(form.container!.validate(['members.1'])).resolves.toMatchObject({ outcome: 'invalid' });

	form.container!.fieldArray('members').remove(0);

	await expect.poll(() => hostsOf(root).length).toBe(1);
	await new Promise((resolve) => setTimeout(resolve, 20));
	expect(fieldOf(hostsOf(root)[0]!).readOnly).toBe(true);
	await expect(form.container!.validate()).resolves.toMatchObject({ outcome: 'invalid' });
	expect(form.container!.getSnapshot().errors['members.0']).toMatchObject({ type: 'loadPending' });
	await expect(form.container!.checkValidity()).resolves.toBe(false);
	release();
});

test('a submit made in code holds a lazy field a render added since, with no event of the page before it', async () => {
	const { root, form, runtime, release } = await mount(single([]));
	form.container!.fieldArray('members').append('support');
	await expect.poll(() => hostsOf(root).length).toBe(1);

	await expect(runtime().submit()).resolves.toBe('invalid');

	expect(form.container!.getSnapshot().errors['members.0']).toMatchObject({ type: 'loadPending' });
	release();
});

test('a Next made in code holds a lazy field a render added since, with no event of the page before it', async () => {
	const { root, form, runtime, release } = await mount({
		id: 'rows-wizard',
		view: { $type: 'wizard' },
		steps: [
			{ id: 'first', title: 'First', elements: [members([])] },
			{ id: 'second', title: 'Second', elements: [{ $type: 'submit', label: 'Send' }] },
		],
	});
	form.container!.fieldArray('members').append('support');
	await expect.poll(() => hostsOf(root).length).toBe(1);

	await expect(runtime().next()).resolves.toBe('invalid');

	expect(runtime().getSnapshot().current).toBe('first');
	expect(form.container!.getSnapshot().errors['members.0']).toMatchObject({ type: 'loadPending' });
	release();
});

test('a step the visitor reaches later holds its lazy field when it renders, with no interaction in it', async () => {
	const { root, form, runtime, release } = await mount({
		id: 'later-step',
		view: { $type: 'wizard' },
		steps: [
			{ id: 'first', title: 'First', elements: [{ $type: 'input', name: 'name', label: 'Name' }] },
			{ id: 'second', title: 'Second', elements: [members(['support'])] },
		],
	});

	await expect(runtime().next()).resolves.toBe('moved');

	await expect.poll(() => hostsOf(root).length).toBe(1);
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(fieldOf(hostsOf(root)[0]!).readOnly).toBe(true);
	await expect(form.container!.checkValidity()).resolves.toBe(false);
	release();
});
