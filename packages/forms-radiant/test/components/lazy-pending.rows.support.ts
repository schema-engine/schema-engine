import { createRoot } from '@ecopages/jsx/client';
import type { FormRuntime } from '@schema-engine/forms';
import { expect, onTestFinished, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';
import { ArrayElementRegistration } from '@/elements/inputs/form-array-elements.registration';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { CardRecipe, WizardRecipe } from '@/recipes';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { flakyCombobox, holdNetwork, network } from './lazy-failure.support';

/**
 * Lazy fields that live in the rows of an array, whose paths move with the rows and which a render adds after the form
 * bound. The chunk never arrives, so every test releases it into a failure.
 */
export const engine = createRadiantFormEngine({
	elements: [InputElementRegistration, ArrayElementRegistration, flakyCombobox, SubmitButtonElementRegistration],
	recipes: [CardRecipe, WizardRecipe],
});

export const members = (defaultValue: string[], extra: Record<string, unknown> = {}) => ({
	$type: 'arrayElements',
	name: 'members',
	label: 'Members',
	defaultValue,
	elements: [
		{ $type: 'combobox', name: 'team', label: 'Team', options: [{ value: 'support', label: 'Support' }], ...extra },
	],
});

export const single = (defaultValue: string[], extra: Record<string, unknown> = {}) => ({
	id: 'rows',
	steps: [
		{ id: 'main', title: 'Main', elements: [members(defaultValue, extra), { $type: 'submit', label: 'Send' }] },
	],
});

export async function mount(config: object) {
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

export const hostsOf = (root: Element) => [...root.querySelectorAll<HTMLElement>(COMBOBOX_TAG)];
