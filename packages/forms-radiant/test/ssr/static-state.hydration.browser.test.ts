import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FormController } from '@/adapters/radiant/controller';
import { FormRendererElement } from '@/components/internals/form-renderer';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

/** The server's markup in the document, before its hosts have an engine. */
function serverMarkup() {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrStaticStateHtml').replaceAll('<\\/script>', '</script>');
	onTestFinished(() => app.remove());
	document.body.append(app);
	const button = () => app.querySelector<HTMLButtonElement>('se-live-element[data-se-element-id="send"] button')!;
	const bind = async () => {
		app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createFormEngine({
			elements: schemaFormRegistrations,
		});
		const form = new FormController(app.querySelector('rui-form')!);
		await expect.poll(() => form.container).toBeTruthy();
		await settle();
		return containerOf(form.host);
	};
	return { app, button, bind };
}

test('a server-rendered submit button keeps its node while its state does not change, then follows it', async () => {
	const { app, button, bind } = serverMarkup();
	const server = button();
	const code = app.querySelector<HTMLInputElement>('input[name="code"]')!;
	await userEvent.type(code, 'typed');

	const container = await bind();
	expect(button()).toBe(server);
	expect(code.value).toBe('typed');
	expect(document.activeElement).toBe(code);

	container.setValue('mode', 'lock');
	await expect.poll(() => button().disabled).toBe(true);
	container.setValue('mode', 'open');
	await expect.poll(() => button().disabled).toBe(false);
	expect(app.querySelectorAll('se-live-element[data-se-element-id="send"] button')).toHaveLength(1);
});

test('a button keeps its node when its form moves in the document, before and after its state changed', async () => {
	const { app, button, bind } = serverMarkup();
	const server = button();
	const container = await bind();
	const move = async () => {
		app.remove();
		document.body.append(app);
		await settle();
	};

	await move();
	expect(button()).toBe(server);

	container.setValue('mode', 'lock');
	await expect.poll(() => button().disabled).toBe(true);
	const rendered = button();
	await move();
	expect(button()).toBe(rendered);
	container.setValue('mode', 'open');
	await expect.poll(() => button().disabled).toBe(false);
});

test('a button with no id in a server-rendered row, and in a row added later, follows the list around it', async () => {
	const { app, bind } = serverMarkup();
	const rows = () =>
		[...app.querySelectorAll<HTMLButtonElement>('[data-se-row-id] button[type="submit"]')].map((button) => [
			button.textContent?.trim(),
			button.disabled,
		]);
	const container = await bind();
	const lock = async (count: number) => {
		container.setValue('mode', 'lock');
		await expect.poll(rows).toEqual(Array.from({ length: count }, () => ['Send row', true]));
		container.setValue('mode', 'open');
		await expect.poll(rows).toEqual(Array.from({ length: count }, () => ['Send row', false]));
	};

	await lock(1);
	container.fieldArray('rows').append([{ note: 'two' }]);
	await lock(2);
	container.fieldArray('rows').remove(0);
	await lock(1);
});
