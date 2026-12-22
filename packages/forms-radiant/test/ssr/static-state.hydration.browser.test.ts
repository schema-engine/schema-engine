import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FormController } from '@/adapters/radiant/controller';
import { FormRendererElement } from '@/components/internals/form-renderer';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

test('a server-rendered submit button keeps its node while its state does not change, then follows it', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrStaticStateHtml').replaceAll('<\\/script>', '</script>');
	onTestFinished(() => app.remove());
	document.body.append(app);
	const button = () => app.querySelector<HTMLButtonElement>('button[type="submit"]')!;
	const server = button();
	const code = app.querySelector<HTMLInputElement>('input[name="code"]')!;
	await userEvent.type(code, 'typed');

	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createFormEngine({
		elements: schemaFormRegistrations,
	});
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await settle();
	expect(button()).toBe(server);
	expect(code.value).toBe('typed');
	expect(document.activeElement).toBe(code);

	const container = containerOf(form.host);
	container.setValue('mode', 'lock');
	await expect.poll(() => button().disabled).toBe(true);
	container.setValue('mode', 'open');
	await expect.poll(() => button().disabled).toBe(false);
	expect(app.querySelectorAll('button[type="submit"]')).toHaveLength(1);
});
