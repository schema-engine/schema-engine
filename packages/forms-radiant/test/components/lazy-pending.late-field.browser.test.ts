import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { ArrayElementRegistration } from '@/elements/inputs/form-array-elements.registration';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { flakyCombobox, holdNetwork, network, watchSubmission } from './lazy-failure.support';

/**
 * A lazy field that a render adds after the form bound and after a submit button took focus: the form is asked to
 * submit by activating that button (`click`, which Radiant UI turns into the submission itself and cancels the native
 * `submit` event for), with no pointer press or focus move in between.
 */
const engine = createRadiantFormEngine({
	elements: [ArrayElementRegistration, flakyCombobox, SubmitButtonElementRegistration],
});

const config = {
	id: 'late-field',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'arrayElements',
					name: 'members',
					label: 'Members',
					defaultValue: [],
					elements: [
						{
							$type: 'combobox',
							name: 'team',
							label: 'Team',
							options: [{ value: 'support', label: 'Support' }],
						},
					],
				},
				{ $type: 'submit', label: 'Send' },
			],
		},
	],
};

test('activating a focused submit button holds a lazy field a render added since, so the submit is refused', async () => {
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
	const button = root.querySelector<HTMLButtonElement>('button[type=submit]')!;
	button.focus();
	const events = watchSubmission(root);

	form.container!.fieldArray('members').append('support');
	await expect.poll(() => root.querySelector(COMBOBOX_TAG)).toBeTruthy();
	button.click();

	await expect.poll(() => events).toContain('invalid');
	expect(events).not.toContain('start');
	expect(form.container!.getSnapshot().errors['members.0']).toMatchObject({ type: 'loadPending' });
});
