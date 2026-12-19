import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { FieldSetRegistration } from '@/elements/inputs/form-fieldset.registration';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { flakyCombobox, holdNetwork, network, watchSubmission } from './lazy-failure.support';

const engine = createRadiantFormEngine({
	elements: [InputElementRegistration, FieldSetRegistration, flakyCombobox, SubmitButtonElementRegistration],
});

const config = {
	id: 'lazy-hidden',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'mode', name: 'mode' },
				{
					$type: 'fieldSet',
					id: 'company',
					name: 'company',
					constraints: [{ field: 'mode', operator: 'equals', value: 'yes', $type: 'show' }],
					elements: [
						{ $type: 'combobox', id: 'team', name: 'team', options: [{ value: 'news', label: 'News' }] },
					],
				},
				{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
			],
		},
	],
};

test('a lazy widget in a hidden fieldset loads at render, and holds up a submission only once it shows', async () => {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	network.online = false;
	const release = holdNetwork();
	onTestFinished(() => release());
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	const submitted = vi.fn();
	createRoot(root).render(
		FormRenderer({
			config: engine.validateForm(config),
			engine,
			onSubmit: (values: unknown) => submitted(values),
		}),
	);
	const form = new FormController(root.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();

	await expect.poll(() => root.querySelector(COMBOBOX_TAG)).toBeTruthy();
	expect(network.attempts).toBeGreaterThan(0);
	release();
	await expect.poll(() => root.querySelector(`${COMBOBOX_TAG}[data-load-failed]`)).toBeTruthy();

	root.querySelector('form')!.requestSubmit();

	await expect.poll(() => submitted.mock.calls.length).toBe(1);

	const events = watchSubmission(root);
	form.container!.setValue('mode', 'yes');
	root.querySelector('form')!.requestSubmit();

	await expect.poll(() => events).toContain('invalid');
	expect(form.container!.getSnapshot().errors['company.team']).toMatchObject({ type: 'loadFailed' });
	expect(submitted).toHaveBeenCalledTimes(1);
});
