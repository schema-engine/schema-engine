import { userEvent } from 'vitest/browser';
import { expect, inject, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer.script';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { engine, fieldOf, holdNetwork, hosts, network, watchSubmission } from './lazy-failure.support';

test('a form instance that is detached and attached again holds its unresolved field again, as it did when it bound', async () => {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	network.online = false;
	const release = holdNetwork();
	onTestFinished(() => release());
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	const app = document.createElement('div');
	app.innerHTML = inject('ssrChoiceHtml');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = engine;
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	const host = app.querySelector<HTMLElement>(COMBOBOX_TAG)!;
	await expect.poll(() => fieldOf(host).readOnly).toBe(true);

	app.remove();
	await expect.poll(() => fieldOf(host).readOnly).toBe(false);
	document.body.append(app);

	await expect.poll(() => fieldOf(host).readOnly).toBe(true);
	await expect(form.container!.checkValidity()).resolves.toBe(false);
	release();
});

test('a combobox the server rendered takes no typing while its chunk is on its way, blocks the submit, and holds the value it had once the chunk arrives', async () => {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	network.online = true;
	const release = holdNetwork();
	onTestFinished(() => release());
	const app = document.createElement('div');
	app.innerHTML = inject('ssrChoiceHtml');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = engine;
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	const host = app.querySelector<HTMLElement>(COMBOBOX_TAG)!;
	const input = host.querySelector<HTMLInputElement>('[data-combobox-input]')!;
	await expect.poll(() => fieldOf(host).readOnly).toBe(true);
	expect(input.value).toBe('Support');

	await new Promise((resolve) => setTimeout(resolve, 0));
	await expect(form.container!.checkValidity()).resolves.toBe(false);

	await userEvent.type(input, 'zzz');

	expect(input.value).toBe('Support');
	const events = watchSubmission(app);
	app.querySelector('form')!.requestSubmit();
	await expect.poll(() => events).toContain('invalid');
	expect(events).not.toContain('start');
	expect(form.container!.getSnapshot().errors['team']).toMatchObject({ type: 'loadPending' });

	release();

	await expect.poll(() => customElements.get(COMBOBOX_TAG)).toBeDefined();
	await expect.poll(() => fieldOf(host).readOnly).toBe(false);
	await expect.poll(() => form.container!.getSnapshot().errors['team']).toBeUndefined();
	expect(form.container!.getSnapshot().values).toMatchObject({ team: 'support' });
	expect(input.value).toBe('Support');
});
