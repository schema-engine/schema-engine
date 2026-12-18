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

/** The values of `typedStartValues`, which `renderStartValuesSsrHtml` renders as a snapshot on the server only. */
const typedStartValues = { terms: false, alerts: false, notes: 'Typed notes', code: '123456' };

function mountServerMarkup(html = inject('ssrStartValuesHtml')) {
	const app = document.createElement('div');
	app.innerHTML = html;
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

/** What each control shows and what a native reset would return it to, for the four controls of the fixture. */
const shown = (server: ReturnType<typeof mountServerMarkup>['server']) => ({
	checked: [server.checkbox.checked, server.switch.checked],
	defaultChecked: [server.checkbox.defaultChecked, server.switch.defaultChecked],
	text: server.textarea.value,
	defaultText: server.textarea.defaultValue,
	code: codeOf(server.slots),
	defaultCode: server.slots.map((slot) => slot.defaultValue).join(''),
});

const startShown = {
	checked: [true, true],
	defaultChecked: [true, true],
	text: 'Start notes',
	defaultText: 'Start notes',
	code: '987654',
	defaultCode: '987654',
};

async function editEveryControl(server: ReturnType<typeof mountServerMarkup>['server']) {
	await userEvent.click(server.checkbox);
	await userEvent.click(server.switch);
	await userEvent.fill(server.textarea, 'Edited');
	await userEvent.clear(server.slots[0]!);
	await userEvent.type(server.slots[1]!, '5');
	expect(shown(server).defaultCode).toBe('987654');
}

test('a reset keeps the start values the server printed', async () => {
	const { server, container } = mountServerMarkup();
	const form = await container();
	await expect.poll(() => form.getSnapshot().values).toEqual(startValues);

	await editEveryControl(server);
	await expect.poll(() => form.getSnapshot().dirty).toEqual({ terms: true, alerts: true, notes: true, code: true });
	expect(shown(server).defaultCode).toBe('987654');

	form.reset();

	await expect.poll(() => form.getSnapshot().values).toEqual(startValues);
	expect(form.getSnapshot().dirty).toEqual({});
	expect(shown(server)).toEqual(startShown);
});

test('a native reset returns every control to the start values the server printed', async () => {
	const { app, server, container } = mountServerMarkup();
	const form = await container();
	await expect.poll(() => form.getSnapshot().values).toEqual(startValues);

	await editEveryControl(server);
	await expect.poll(() => form.getSnapshot().dirty).toEqual({ terms: true, alerts: true, notes: true, code: true });
	app.querySelector('form')!.reset();

	await expect.poll(() => form.getSnapshot().values).toEqual(startValues);
	expect(form.getSnapshot().dirty).toEqual({});
	expect(shown(server)).toEqual(startShown);
});

test('a native reset of a form that rendered what a visitor typed returns to the config defaults', async () => {
	const { app, server, container } = mountServerMarkup(inject('ssrTypedStartValuesHtml'));
	const form = await container();
	await expect.poll(() => form.getSnapshot().values).toEqual(typedStartValues);
	expect(shown(server).text).toBe('Typed notes');
	expect(shown(server).code).toBe('123456');

	app.querySelector('form')!.reset();

	await expect.poll(() => form.getSnapshot().values).toEqual(startValues);
	expect(shown(server).checked).toEqual([true, true]);
	expect(shown(server).text).toBe('Start notes');
	expect(shown(server).code).toBe('987654');
});

test('a textarea default that opens with a line break keeps it, however the break is written', () => {
	const template = document.createElement('template');
	template.innerHTML = inject('ssrTextareaBreaksHtml');

	const values = ['lf', 'cr', 'crlf'].map(
		(name) => template.content.querySelector<HTMLTextAreaElement>(`textarea[name="${name}"]`)!.value,
	);

	expect(values).toEqual(['\nfirst', '\nfirst', '\nfirst']);
});
