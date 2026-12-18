import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { configWithSubmit, engine, fieldOf, holdNetwork, network, watchSubmission } from './lazy-failure.support';

/**
 * A slow chunk: the combobox's module has been asked for and has not arrived. The form must not submit around a
 * field whose widget is not there yet. A module that is defined stays defined for the page, so every test but the last
 * lets the chunk fail.
 */
const submitted = vi.fn();

/** A form the client rendered, whose combobox chunk is held back until `release`, then arrives or fails by `online`. */
async function mount(online: boolean) {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	network.online = online;
	const release = holdNetwork();
	onTestFinished(() => release());
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	submitted.mockReset();
	createRoot(root).render(
		FormRenderer({
			config: engine.validateForm(configWithSubmit),
			engine,
			onSubmit: (values: unknown) => {
				submitted(values);
			},
		}),
	);
	await expect.poll(() => root.querySelector(COMBOBOX_TAG)).toBeTruthy();
	const form = new FormController(root.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	return { root, form, host: root.querySelector<HTMLElement>(COMBOBOX_TAG)!, release };
}

test('a field whose chunk is on its way is invalid for the form once the bridge has settled, before any interaction', async () => {
	const { form, release } = await mount(false);
	await new Promise((resolve) => setTimeout(resolve, 0));

	await expect(form.container!.checkValidity()).resolves.toBe(false);
	release();
});

test('a field whose chunk is on its way is read-only and a focusable, unavailable placeholder where a blocked submit leaves focus', async () => {
	const { root, host, release } = await mount(false);
	await expect.poll(() => fieldOf(host).readOnly).toBe(true);
	expect(host.hasAttribute('data-load-failed')).toBe(false);

	root.querySelector('form')!.requestSubmit();

	await expect.poll(() => host.contains(document.activeElement)).toBe(true);
	expect(document.activeElement).toBe(host);
	expect(host.getAttribute('aria-disabled')).toBe('true');
	release();
});

test('a chunk that fails while it is pending replaces the pending fact with the failed one', async () => {
	const { root, form, host, release } = await mount(false);
	root.querySelector('form')!.requestSubmit();
	await expect.poll(() => form.container!.getSnapshot().errors['team']).toMatchObject({ type: 'loadPending' });

	release();

	await expect.poll(() => form.container!.getSnapshot().errors['team']).toMatchObject({ type: 'loadFailed' });
	expect(host.hasAttribute('data-load-failed')).toBe(true);
});

test('a field whose chunk is still on its way blocks the submit, and a submit once it has arrived sends its value', async () => {
	const { root, form, host, release } = await mount(true);
	const events = watchSubmission(root);

	root.querySelector('form')!.requestSubmit();

	await expect.poll(() => events).toContain('invalid');
	expect(form.container!.getSnapshot().errors['team']).toMatchObject({
		type: 'loadPending',
		params: { tag: COMBOBOX_TAG },
	});
	expect(submitted).not.toHaveBeenCalled();
	expect(customElements.get(COMBOBOX_TAG)).toBeUndefined();

	release();

	await expect.poll(() => customElements.get(COMBOBOX_TAG)).toBeDefined();
	await expect.poll(() => form.container!.getSnapshot().errors['team']).toBeUndefined();
	expect(fieldOf(host).readOnly).toBe(false);
	for (const name of ['aria-disabled', 'tabindex', 'role']) {
		expect(host.hasAttribute(name), name).toBe(false);
	}
	root.querySelector('form')!.requestSubmit();
	await expect.poll(() => submitted.mock.calls.length).toBe(1);
	expect(submitted).toHaveBeenCalledWith(expect.objectContaining({ team: 'support' }));
});
