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

/** The server's markup upgraded in this document, where the tags are defined, so a parent upgrades before its controls. */
async function mountServed(html: string, before: (app: HTMLElement) => void) {
	const app = document.createElement('div');
	app.innerHTML = html;
	before(app);
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createAcmeEngine();
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await new Promise((resolve) => setTimeout(resolve, 500));
	return { app, container: containerOf(app.querySelector('rui-form')!) };
}

/** What a visitor can do to the markup while no script runs, the checkbox of the tag's own markup included. */
function set(app: HTMLElement): void {
	app.querySelectorAll<HTMLInputElement>('input[name="channel"]')[2]!.checked = true;
	for (const pin of app.querySelectorAll<HTMLInputElement>('.acme-pin')) pin.checked = true;
}

test('a choice made before its tag upgrades is kept when the parents upgrade first', async () => {
	const { container } = await mountServed(inject('ssrControlFieldHtml'), set);

	expect(container.getSnapshot().values).toMatchObject({ one: 2, many: [3, 1], channel: 3 });
});

test('a read-only tag changed before it upgrades keeps what the server printed when its field upgrades first', async () => {
	const { app, container } = await mountServed(inject('ssrReadOnlyControlFieldHtml'), set);

	expect(container.getSnapshot().values).toMatchObject({ one: 2, many: [3, 1], channel: 2 });
	expect(app.querySelector('.acme-select [data-select-value]')!.textContent).toBe('Two');
});
