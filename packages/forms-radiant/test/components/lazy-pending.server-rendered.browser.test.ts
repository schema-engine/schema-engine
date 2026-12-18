import { userEvent } from 'vitest/browser';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer.script';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { engine, fieldOf, holdNetwork, hosts, network, watchSubmission } from './lazy-failure.support';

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
