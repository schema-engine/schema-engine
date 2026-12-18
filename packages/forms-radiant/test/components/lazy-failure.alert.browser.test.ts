import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { SubmissionAlertElementContract } from '@schema-engine/forms/default-elements';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormSubmissionAlert, SUBMISSION_ALERT_TAG } from '@/elements/content/form-submission-alert.view';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { lazyRender, loadLazyElements } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { hosts } from './lazy-failure.support';

/**
 * The submission alert is one of the lazy widgets but no field control: it has no field, no name and no value to hold.
 * Its chunk is out of reach until `network.online`.
 */
const network = { online: false };

const flakyAlert = {
	...SubmissionAlertElementContract,
	render: lazyRender(
		SUBMISSION_ALERT_TAG,
		() =>
			network.online ? import('@/elements/content/form-submission-alert') : Promise.reject(new Error('offline')),
		FormSubmissionAlert,
	),
};

const engine = createRadiantFormEngine({
	elements: [InputElementRegistration, SubmitButtonElementRegistration, flakyAlert],
});

test('a submission alert whose chunk fails is left as printed, and upgrades when the chunk arrives', async () => {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	createRoot(root).render(
		FormRenderer({
			config: engine.validateForm({
				id: 'lazy-alert',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{ $type: 'submission-alert' },
							{ $type: 'input', id: 'name', name: 'name', label: 'Name' },
							{ $type: 'submit', label: 'Send' },
						],
					},
				],
			}),
			engine,
		}),
	);
	await expect.poll(() => root.querySelector(SUBMISSION_ALERT_TAG)).toBeTruthy();
	await expect.poll(() => error.mock.calls.length).toBeGreaterThan(0);
	const host = root.querySelector<HTMLElement>(SUBMISSION_ALERT_TAG)!;

	for (const name of ['data-se-load-failed', 'data-rui-control', 'aria-disabled', 'tabindex', 'role']) {
		expect(host.hasAttribute(name), name).toBe(false);
	}

	network.online = true;
	await loadLazyElements([flakyAlert]);

	expect(customElements.get(SUBMISSION_ALERT_TAG)).toBeDefined();
	expect(host.matches(':defined')).toBe(true);
});
