import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';
import { createOrphanEngine } from './orphan-engine';

/** The defaults of `renderChoiceSsrHtml`, which runs on the server only. */
const choiceSsrValues = { topic: 'sales', team: 'support', channel: 'sales' };

function mountServerMarkup() {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrChoiceHtml');
	const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
	renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const server = {
		selectRoot: app.querySelector('se-select .rui-select')!,
		selectTrigger: app.querySelector('se-select [data-select-trigger]')!,
		comboboxInput: app.querySelector<HTMLInputElement>('se-combobox [data-combobox-input]')!,
		radios: [...app.querySelectorAll<HTMLInputElement>('se-radio-group input[type="radio"]')],
	};
	document.body.append(app);
	onTestFinished(() => app.remove());
	return { app, server, form: new FormController(app.querySelector('rui-form')!) };
}

test('select, combobox and radio hydrate on the markup the server printed', async () => {
	const { app, server, form } = mountServerMarkup();
	expect(server.radios).toHaveLength(3);

	await expect.poll(() => form.container).toBeTruthy();
	await expect.poll(() => containerOf(app.querySelector('rui-form')!).getSnapshot().values).toEqual(choiceSsrValues);

	expect(app.querySelector('se-select .rui-select')).toBe(server.selectRoot);
	expect(app.querySelector('se-select [data-select-trigger]')).toBe(server.selectTrigger);
	expect(app.querySelector('se-combobox [data-combobox-input]')).toBe(server.comboboxInput);
	expect([...app.querySelectorAll('se-radio-group input[type="radio"]')]).toEqual(server.radios);
	expect(server.selectTrigger.textContent).toBe('Sales');
	expect(server.comboboxInput.value).toBe('Support');
	expect(server.radios.find((radio) => radio.checked)?.value).toBe('sales');
});

test('a hydrated combobox shows the label of a value set from code', async () => {
	const { app, server, form } = mountServerMarkup();
	await expect.poll(() => form.container).toBeTruthy();

	containerOf(app.querySelector('rui-form')!).setValue('team', 'news');

	await expect.poll(() => server.comboboxInput.value).toBe('News');
	expect(app.querySelector('se-combobox [data-combobox-input]')).toBe(server.comboboxInput);
});

test('a hydrated combobox with a value opens with every option', async () => {
	const { app, server, form } = mountServerMarkup();
	await expect.poll(() => form.container).toBeTruthy();
	await expect.poll(() => server.comboboxInput.hasAttribute('data-rui-selection-text')).toBe(true);

	await userEvent.click(app.querySelector<HTMLElement>('se-combobox [data-combobox-trigger]')!);

	await expect
		.poll(() =>
			[...app.querySelectorAll<HTMLElement>('se-combobox [role="option"]')]
				.filter((option) => option.checkVisibility())
				.map((option) => option.getAttribute('data-value')),
		)
		.toEqual(['news', 'sales', 'support']);
});

test('bound choices that hold a value no option has hydrate without writing another value for them', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrOrphanHtml');
	const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
	renderer.engine = createOrphanEngine();
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

	await expect.poll(() => form.container).toBeTruthy();
	await new Promise((resolve) => setTimeout(resolve, 200));

	expect(containerOf(app.querySelector('rui-form')!).getSnapshot().values).toEqual({
		animal: 'cat',
		one: 'lab',
		two: 'lab',
		three: 'lab',
	});
	expect(logged).not.toHaveBeenCalled();
});
