import '@ecopages/radiant/client/install-hydrator';
import { userEvent } from 'vitest/browser';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

/** The defaults of `renderStartValuesSsrHtml`, which runs on the server only. */
const startValues = { terms: true, alerts: true, notes: 'Start notes', code: '987654' };

function mountServerMarkup() {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrStartValuesHtml');
	const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
	renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const server = {
		checkbox: app.querySelector<HTMLInputElement>('input[type="checkbox"][name="terms"]')!,
		switch: app.querySelector<HTMLInputElement>('input[role="switch"][name="alerts"]')!,
		textarea: app.querySelector<HTMLTextAreaElement>('textarea[name="notes"]')!,
		slots: [...app.querySelectorAll<HTMLInputElement>('se-input-otp input')],
	};
	document.body.append(app);
	onTestFinished(() => app.remove());
	const rui = app.querySelector('rui-form')!;
	return {
		app,
		server,
		container: async () => (
			await expect.poll(() => new FormController(rui).container).toBeTruthy(),
			containerOf(rui)
		),
	};
}

const codeOf = (slots: HTMLInputElement[]) => slots.map((slot) => slot.value).join('');

test('the server markup shows each start value before the scripts run', () => {
	const { server } = mountServerMarkup();

	expect(server.checkbox.checked).toBe(true);
	expect(server.switch.checked).toBe(true);
	expect(server.textarea.value).toBe('Start notes');
	expect(codeOf(server.slots)).toBe('987654');
});

test('a form hydrates on the start values it printed, with no edit and nothing dirty', async () => {
	const { app, server, container } = mountServerMarkup();
	const form = await container();

	await expect.poll(() => form.getSnapshot().values).toEqual(startValues);
	expect(form.getSnapshot().dirty).toEqual({});
	expect(app.querySelector('input[type="checkbox"][name="terms"]')).toBe(server.checkbox);
	expect(app.querySelector('textarea[name="notes"]')).toBe(server.textarea);
	expect([...app.querySelectorAll('se-input-otp input')]).toEqual(server.slots);
	expect(server.checkbox.checked).toBe(true);
	expect(server.switch.checked).toBe(true);
	expect(server.textarea.value).toBe('Start notes');
	expect(codeOf(server.slots)).toBe('987654');
	expect([server.checkbox.defaultChecked, server.switch.defaultChecked]).toEqual([true, true]);
	expect(server.textarea.defaultValue).toBe('Start notes');
	expect(server.slots.map((slot) => slot.defaultValue).join('')).toBe('987654');
});

test('a reset keeps the start values the server printed', async () => {
	const { server, container } = mountServerMarkup();
	const form = await container();
	await expect.poll(() => form.getSnapshot().values).toEqual(startValues);

	await userEvent.click(server.checkbox);
	await userEvent.click(server.switch);
	await userEvent.fill(server.textarea, 'Edited');
	await userEvent.clear(server.slots[0]!);
	await expect.poll(() => form.getSnapshot().dirty).toEqual({ terms: true, alerts: true, notes: true, code: true });

	form.reset();

	await expect.poll(() => form.getSnapshot().values).toEqual(startValues);
	expect(form.getSnapshot().dirty).toEqual({});
	expect(server.checkbox.checked).toBe(true);
	expect(server.switch.checked).toBe(true);
	expect(server.textarea.value).toBe('Start notes');
	expect(codeOf(server.slots)).toBe('987654');
});
