import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

test.each(['se-select', 'se-combobox'])(
	'a multiple %s hydrates on the container the server printed and paints its chips into it',
	async (host) => {
		const app = document.createElement('div');
		app.innerHTML = inject('ssrMultipleChoiceHtml');
		const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
		renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
		const served = app.querySelector(`${host} [data-tag-group]`);
		expect(served).not.toBeNull();
		const servedChips = [...served!.querySelectorAll('[data-tag]')].map((chip) => chip.getAttribute('data-value'));
		document.body.append(app);
		onTestFinished(() => app.remove());

		await expect.poll(() => new FormController(app.querySelector('rui-form')!).container).toBeTruthy();

		const chips = () =>
			[...app.querySelectorAll(`${host} [data-tag-group] [data-rui-managed-list] [data-tag]`)].map((chip) =>
				chip.getAttribute('data-value'),
			);
		await expect.poll(chips).toEqual(['support', 'news']);
		expect(chips()).toEqual(servedChips);
		expect(app.querySelector(`${host} [data-tag-group]`)).toBe(served);
		expect(
			containerOf(app.querySelector('rui-form')!).getValue(host === 'se-select' ? 'select' : 'combobox'),
		).toEqual(['support', 'news']);
	},
);
