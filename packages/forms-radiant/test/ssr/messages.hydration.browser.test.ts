import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { germanMessages } from './messages-fixture';

function mountServerMarkup() {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrMessagesHtml');
	expect(customElements.get('se-form-renderer')).toBe(FormRendererElement);
	document.body.append(app);
	onTestFinished(() => app.remove());
	return { app, renderer: app.querySelector<FormRendererElement>('se-form-renderer')! };
}

const chipListNames = (app: HTMLElement) =>
	[...app.querySelectorAll('[data-rui-managed-list]')].map((list) => list.getAttribute('aria-label'));

const labelOf = (app: HTMLElement, selector: string) => app.querySelector(selector)!.getAttribute('aria-label');

/** The names the chip lists take from their views, which the control reads when it paints a list. */
const chipGroupLabels = (app: HTMLElement) =>
	[...app.querySelectorAll('[data-tag-group]')].map((group) => group.getAttribute('data-label'));

function expectGermanNames(app: HTMLElement) {
	expect(chipGroupLabels(app)).toEqual([germanMessages.selectedOptions, germanMessages.selectedOptions]);
	expect(labelOf(app, 'se-select [data-select-clear]')).toBe(germanMessages.clearSelection);
	expect(labelOf(app, 'se-select [data-select-toggle]')).toBe(germanMessages.showOptions);
	expect(labelOf(app, 'se-combobox [data-combobox-clear]')).toBe(germanMessages.clearSelection);
	expect(labelOf(app, 'se-combobox [data-combobox-trigger]')).toBe(germanMessages.showSuggestions);
	expect(labelOf(app, 'se-input-otp input')).toBe('Zeichen 1 von 4');
}

const channelsText = (app: HTMLElement) => app.querySelector('se-checkbox-group')!.closest('se-field')!.textContent;

test('server markup hydrates with its messages when the app assigns only the engine', async () => {
	const { app, renderer } = mountServerMarkup();
	renderer.engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();

	await expect
		.poll(() => chipListNames(app))
		.toEqual([germanMessages.selectedOptions, germanMessages.selectedOptions]);
	expectGermanNames(app);
	expect(renderer.messages).toEqual(germanMessages);
	await expect.poll(() => channelsText(app)).toContain(germanMessages.required);
});

test('server markup keeps its names while the app has not assigned the engine', async () => {
	const { app } = mountServerMarkup();

	await expect.poll(() => channelsText(app)).toContain(germanMessages.required);
	expectGermanNames(app);
});
