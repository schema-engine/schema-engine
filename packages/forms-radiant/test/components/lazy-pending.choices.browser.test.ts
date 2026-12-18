import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/combobox';
import '@ecopages/radiant-ui/radio-group';
import { userEvent } from 'vitest/browser';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer.script';
import { ComboboxElementContract, RadioElementContract } from '@schema-engine/forms/default-elements';
import { COMBOBOX_TAG, FormCombobox } from '@/elements/inputs/form-combobox.view';
import { FormRadio, RADIO_GROUP_TAG } from '@/elements/inputs/form-radio.view';
import { SelectElementRegistration } from '@/elements/inputs/form-select.registration';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';
import { lazyRender } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { fieldOf, hosts } from './lazy-failure.support';

/**
 * The choice widgets of a server-rendered form while their hosts are pending, in a page that already defines Radiant UI's
 * own combobox and radio group: what a visitor picks reaches neither the form nor the value the form submits.
 */
const opened = Promise.withResolvers<void>();
const elements = [
	InputElementRegistration,
	SelectElementRegistration,
	{
		...ComboboxElementContract,
		render: lazyRender(
			COMBOBOX_TAG,
			() => opened.promise.then(() => import('@/elements/inputs/form-combobox')),
			FormCombobox,
		),
	},
	{
		...RadioElementContract,
		render: lazyRender(
			RADIO_GROUP_TAG,
			() => opened.promise.then(() => import('@/elements/inputs/form-radio')),
			FormRadio,
		),
	},
];

const engine = createRadiantFormEngine({ elements });

test('a pick in a server-rendered combobox or radio group does not reach the form while its host is pending', async () => {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const app = document.createElement('div');
	app.innerHTML = inject('ssrChoiceHtml');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = engine;
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	const combobox = app.querySelector<HTMLElement>(COMBOBOX_TAG)!;
	const group = app.querySelector<HTMLElement>(RADIO_GROUP_TAG)!;
	await expect.poll(() => fieldOf(combobox).readOnly).toBe(true);
	await expect.poll(() => fieldOf(group).readOnly).toBe(true);
	const input = combobox.querySelector<HTMLInputElement>('[data-combobox-input]')!;
	const radios = [...group.querySelectorAll<HTMLInputElement>('input[type=radio]')];
	const before = radios.map((radio) => radio.checked);

	await userEvent.click(input);
	await userEvent.keyboard('{ArrowDown}{Enter}');
	await userEvent.click(radios.find((radio) => !radio.checked)!);

	expect(radios.map((radio) => radio.checked)).toEqual(before);
	expect(form.container!.getSnapshot().values).toMatchObject({ team: 'support', channel: 'sales' });
	expect(input.value).toBe('Support');

	opened.resolve();

	await expect.poll(() => customElements.get(COMBOBOX_TAG)).toBeDefined();
	await expect.poll(() => fieldOf(combobox).readOnly).toBe(false);
	expect(form.container!.getSnapshot().values).toMatchObject({ team: 'support', channel: 'sales' });
	expect(input.value).toBe('Support');
});
