import { createRoot } from '@ecopages/jsx/client';
import { afterEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import type { FormMessages } from '@/components';
import { FormRenderer, type FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { germanMessages, messagesSsrConfig } from '../ssr/messages-fixture';
import { fieldOf } from './mount-field';

afterEach(() => document.body.replaceChildren());

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

async function mountForm(messages?: FormMessages) {
	const host = document.createElement('div');
	document.body.append(host);
	createRoot(host).render(FormRenderer({ config: engine.validateForm(messagesSsrConfig), engine, messages }));
	await expect.poll(() => host.querySelector('[data-rui-managed-list]')).toBeTruthy();
	return {
		host,
		renderer: host.querySelector<FormRendererElement>('se-form-renderer')!,
		chipListNames: () =>
			[...host.querySelectorAll('[data-rui-managed-list]')].map((list) => list.getAttribute('aria-label')),
		labelOf: (selector: string) => host.querySelector(selector)!.getAttribute('aria-label'),
		channelsText: () => fieldOf(host, 'channels').textContent,
	};
}

test('a client render names the parts with the messages of its renderer', async () => {
	const { chipListNames, labelOf, channelsText } = await mountForm(germanMessages);

	await expect.poll(() => chipListNames()).toEqual([germanMessages.selectedOptions, germanMessages.selectedOptions]);
	expect(labelOf('se-select [data-select-toggle]')).toBe(germanMessages.showOptions);
	await expect.element(page.getByRole('textbox', { name: 'Zeichen 2 von 4' })).toBeInTheDocument();
	await expect.poll(() => channelsText()).toContain(germanMessages.required);
});

test('a missing message leaves the default', async () => {
	const { chipListNames, labelOf, channelsText } = await mountForm({ showOptions: germanMessages.showOptions });

	await expect.poll(() => chipListNames()).toEqual(['Tags', 'Tags']);
	expect(labelOf('se-select [data-select-toggle]')).toBe(germanMessages.showOptions);
	expect(labelOf('se-select [data-select-clear]')).toBe('Clear selection');
	expect(labelOf('se-combobox [data-combobox-trigger]')).toBe('Show suggestions');
	expect(labelOf('se-input-otp input')).toBe('Character 1 of 4');
	await expect.poll(() => channelsText()).toContain('Required');
});

test('messages assigned later reach the parts, and removing them restores the defaults', async () => {
	const { renderer, chipListNames, labelOf, channelsText } = await mountForm();
	await expect.poll(() => channelsText()).toContain('Required');

	renderer.messages = germanMessages;

	await expect.poll(() => chipListNames()).toEqual([germanMessages.selectedOptions, germanMessages.selectedOptions]);
	await expect.poll(() => labelOf('se-select [data-select-clear]')).toBe(germanMessages.clearSelection);
	await expect.poll(() => labelOf('se-input-otp input')).toBe('Zeichen 1 von 4');
	await expect.poll(() => channelsText()).toContain(germanMessages.required);

	renderer.messages = {};

	await expect.poll(() => labelOf('se-select [data-select-clear]')).toBe('Clear selection');
	await expect.poll(() => labelOf('se-input-otp input')).toBe('Character 1 of 4');
	await expect.poll(() => channelsText()).not.toContain(germanMessages.required);
	expect(channelsText()).toContain('Required');
});
