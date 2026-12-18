import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test } from 'vitest';
import { SubmissionAlertElementContract } from '@schema-engine/forms/default-elements';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { FormSubmissionAlert, SUBMISSION_ALERT_TAG } from '@/elements/content/form-submission-alert.view';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';
import { lazyRender } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { hosts, watchSubmission } from './lazy-failure.support';

/**
 * What the submission alert shows when it connects after the submission it would have reported: a submission that
 * succeeded and was then cleared shows nothing, not an error.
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

const opened = Promise.withResolvers<void>();
const elements = [
	InputElementRegistration,
	SubmitButtonElementRegistration,
	{
		...SubmissionAlertElementContract,
		render: lazyRender(
			SUBMISSION_ALERT_TAG,
			() => opened.promise.then(() => import('@/elements/content/form-submission-alert')),
			FormSubmissionAlert,
		),
	},
];

const lazyEngine = createRadiantFormEngine({ elements });
function mount(engine: typeof lazyEngine, defaults: Record<string, unknown>) {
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

test('an alert that connects after a submission succeeded and was cleared shows nothing, not an error', async () => {
	const root = mount(lazyEngine, { name: 'Ada' });
	await expect.poll(() => root.querySelector('rui-form')).toBeTruthy();
	const form = new FormController(root.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	const events = watchSubmission(root);
	root.querySelector('form')!.requestSubmit();
	await expect.poll(() => events).toContain('complete');
	form.clearSubmission();
	const host = root.querySelector<HTMLElement>(SUBMISSION_ALERT_TAG)!;

	opened.resolve();

	await expect.poll(() => customElements.get(SUBMISSION_ALERT_TAG)).toBeDefined();
	await expect.poll(() => host.matches(':defined')).toBe(true);
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(host.textContent).toBe('');
});
