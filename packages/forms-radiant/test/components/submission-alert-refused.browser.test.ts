import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test } from 'vitest';
import { FormRenderer } from '@/components/internals/form-renderer';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { SubmissionAlertElementRegistration } from '@/elements/content/form-submission-alert.registration';
import { SUBMISSION_ALERT_TAG } from '@/elements/content/form-submission-alert.view';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { hosts } from './lazy-failure.support';

/**
 * A live submission alert, which connects with its form, shows the error of a submission that validation refused: the
 * state a late alert does not carry over (see `lazy-failure.alert-state`).
 */
const config = (alert: Record<string, unknown>) => ({
	id: 'alert-state',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				alert,
				{ $type: 'input', id: 'name', name: 'name', label: 'Name', rules: [{ $type: 'required' }] },
				{ $type: 'submit', label: 'Send' },
			],
		},
	],
});
const alert = {
	$type: 'submission-alert',
	showOn: ['error', 'success'],
	errorMessage: 'Failed',
	successMessage: 'Sent',
};

const liveEngine = createRadiantFormEngine({
	elements: [InputElementRegistration, SubmitButtonElementRegistration, SubmissionAlertElementRegistration],
});

function mount(engine: typeof liveEngine, defaults: Record<string, unknown>) {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	createRoot(root).render(
		FormRenderer({
			config: engine.validateForm(config(alert)),
			engine,
			defaultValues: defaults,
			onSubmit: () => Promise.resolve(),
		}),
	);
	return root;
}

test('a live alert shows the error of a submission that validation refused', async () => {
	const root = mount(liveEngine, { name: '' });
	await expect.poll(() => root.querySelector(SUBMISSION_ALERT_TAG)).toBeTruthy();

	root.querySelector('form')!.requestSubmit();

	await expect.poll(() => root.querySelector(SUBMISSION_ALERT_TAG)!.textContent).toContain('Failed');
});
