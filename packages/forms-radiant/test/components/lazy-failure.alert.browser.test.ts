import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { SubmissionAlertElementContract } from '@schema-engine/forms/default-elements';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormSubmissionAlert, SUBMISSION_ALERT_TAG } from '@/elements/content/form-submission-alert.view';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { lazyRender } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { hosts, watchSubmission } from './lazy-failure.support';

/**
 * The submission alert is one of the lazy widgets but no field control: it has no field, no name and no value to hold.
 * Its chunk is out of reach until `network.online`.
 */
const network = { online: false, attempts: 0 };

const flakyAlert = {
	...SubmissionAlertElementContract,
	render: lazyRender(
		SUBMISSION_ALERT_TAG,
		() => {
			network.attempts += 1;
			return network.online
				? import('@/elements/content/form-submission-alert')
				: Promise.reject(new Error('offline'));
		},
		FormSubmissionAlert,
	),
};

const engine = createRadiantFormEngine({
	elements: [InputElementRegistration, SubmitButtonElementRegistration, flakyAlert],
});

test('a submission alert whose chunk fails is left as printed, and a press loads it once the chunk can arrive, and it then shows a submit that ended while it was away', async () => {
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
							{ $type: 'submission-alert', showOn: ['error'], errorMessage: 'Failed' },
							{ $type: 'input', id: 'name', name: 'name', label: 'Name' },
							{ $type: 'submit', label: 'Send' },
						],
					},
				],
			}),
			engine,
			onSubmit: () => Promise.reject(new Error()),
		}),
	);
	await expect.poll(() => root.querySelector(SUBMISSION_ALERT_TAG)).toBeTruthy();
	await expect.poll(() => error.mock.calls.length).toBeGreaterThan(0);
	const host = root.querySelector<HTMLElement>(SUBMISSION_ALERT_TAG)!;

	for (const name of ['data-load-failed', 'data-rui-control', 'aria-disabled', 'tabindex', 'role']) {
		expect(host.hasAttribute(name), name).toBe(false);
	}

	const press = () =>
		root.querySelector('se-form-instance')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
	const attempts = network.attempts;
	const logged = error.mock.calls.length;
	press();
	press();
	await expect.poll(() => network.attempts).toBe(attempts + 1);
	await Promise.resolve();
	expect(error.mock.calls.length).toBe(logged);
	expect(customElements.get(SUBMISSION_ALERT_TAG)).toBeUndefined();

	const events = watchSubmission(root);
	root.querySelector('form')!.requestSubmit();
	await expect.poll(() => events).toContain('complete');
	expect(host.textContent).not.toContain('Failed');

	network.online = true;
	press();
	await expect.poll(() => customElements.get(SUBMISSION_ALERT_TAG)).toBeDefined();
	expect(host.matches(':defined')).toBe(true);
	await expect.poll(() => host.textContent).toContain('Failed');
});
