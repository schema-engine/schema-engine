import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { configWithSubmit, engine, fieldOf, holdNetwork, network } from './lazy-failure.support';

/**
 * A form that lives in a shadow root, which the page's own listeners see retargeted to the shadow host: its lazy field
 * is held, a submit made in code is refused, and a press inside it tries a failed widget again. The widget may arrive
 * in the last test only.
 */
async function mount(online: boolean) {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	network.online = online;
	const release = holdNetwork();
	onTestFinished(() => release());
	const host = document.createElement('div');
	document.body.append(host);
	onTestFinished(() => host.remove());
	const root = document.createElement('div');
	host.attachShadow({ mode: 'open' }).append(root);
	createRoot(root).render(FormRenderer({ config: engine.validateForm(configWithSubmit), engine }));
	await expect.poll(() => root.querySelector(COMBOBOX_TAG)).toBeTruthy();
	const form = new FormController(root.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	let runtime: Parameters<Parameters<typeof form.watchRuntime>[0]>[0];
	onTestFinished(form.watchRuntime((next) => (runtime = next)));
	await expect.poll(() => runtime).toBeTruthy();
	return { root, form, runtime: () => runtime!, release, field: root.querySelector<HTMLElement>(COMBOBOX_TAG)! };
}

test('a lazy field in a form inside a shadow root is held, and a submit made in code is refused', async () => {
	const { form, runtime, release, field } = await mount(false);

	await expect.poll(() => fieldOf(field).readOnly).toBe(true);
	await expect(runtime().submit()).resolves.toBe('invalid');

	expect(form.container!.getSnapshot().errors['team']).toMatchObject({ type: 'loadPending' });
	release();
});

test('a failed host removed inside an open shadow root leaves no fact behind', async () => {
	const { root, form, release, field } = await mount(false);
	release();
	await expect.poll(() => field.hasAttribute('data-load-failed')).toBe(true);
	await expect(form.container!.checkValidity()).resolves.toBe(false);

	field.closest('se-field')!.remove();

	await expect.poll(() => form.container!.checkValidity()).toBe(true);
	expect(root.querySelector(COMBOBOX_TAG)).toBeNull();
});

test('a press inside a form in a shadow root tries a failed widget again, and the field comes back', async () => {
	const { root, form, release, field } = await mount(false);
	release();
	await expect.poll(() => field.hasAttribute('data-load-failed')).toBe(true);
	network.online = true;

	root.querySelector('input, [data-combobox-input], se-field')!.dispatchEvent(
		new PointerEvent('pointerdown', { bubbles: true, composed: true }),
	);

	await expect.poll(() => customElements.get(COMBOBOX_TAG)).toBeDefined();
	await expect.poll(() => fieldOf(field).readOnly).toBe(false);
	await expect.poll(() => form.container!.getSnapshot().errors['team']).toBeUndefined();
});
