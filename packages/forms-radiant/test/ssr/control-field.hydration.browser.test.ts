import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FormController } from '@schema-engine/forms-radiant';
import type { FormRendererElement } from '@schema-engine/forms-radiant';
import { createAcmeEngine } from '../support/acme-controls';
import { containerOf } from '../components/mount-field';

test('outside tags hydrate on the markup the server printed and hold the values it printed', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrControlFieldHtml');
	const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
	renderer.engine = createAcmeEngine();
	const parts = () => [
		...app.querySelectorAll(
			'.acme-select [data-select-trigger], .acme-combobox input, .acme-radio input, .acme-checks input, .acme-slider [data-thumb="value"]',
		),
	];
	const server = parts();
	expect(server.length).toBeGreaterThan(8);
	const expectServerNodes = () => {
		const now = parts();
		expect(now).toHaveLength(server.length);
		now.forEach((node, index) => expect(node).toBe(server[index]));
	};
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);

	await expect.poll(() => form.container).toBeTruthy();
	const container = containerOf(app.querySelector('rui-form')!);
	await expect
		.poll(() => container.getSnapshot().values)
		.toEqual({ one: 2, many: [3, 1], team: 3, channel: 2, topics: [1, 2], volume: 4 });
	expectServerNodes();

	await userEvent.click(app.querySelector<HTMLElement>('.acme-select [data-select-trigger]')!);
	await userEvent.click(app.querySelector<HTMLElement>('.acme-select [role="option"][data-value="1"]')!);

	await expect.poll(() => container.getSnapshot().values.one).toBe(1);
	expectServerNodes();
});
