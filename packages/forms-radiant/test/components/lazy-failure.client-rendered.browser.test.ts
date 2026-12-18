import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import {
	config,
	engine,
	expectFailed,
	expectFocusOnFailed,
	expectRecovered,
	fieldOf,
	flakyCombobox,
	loadLazyElements,
	network,
	watchFacts,
} from './lazy-failure.support';

/** A form the client rendered, whose combobox chunk is out of reach. */
async function mount() {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	network.online = false;
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	createRoot(root).render(FormRenderer({ config: engine.validateForm(config), engine }));
	await expect.poll(() => root.querySelector(COMBOBOX_TAG)).toBeTruthy();
	const form = new FormController(root.querySelector('rui-form')!);
	const host = root.querySelector<HTMLElement>(COMBOBOX_TAG)!;
	await expectFailed(form, host);
	return { root, form, host };
}

test('a combobox the client rendered whose chunk fails is a named, focusable, unavailable placeholder that a blocked submit focuses', async () => {
	const { root, host } = await mount();

	expect(host.getAttribute('role')).toBe('group');
	const labelId = host.getAttribute('aria-labelledby')!;
	expect(document.getElementById(labelId)?.textContent).toContain('Team');
	expect(host.getAttribute('tabindex')).toBe('0');
	expect(host.hasAttribute('data-rui-control')).toBe(true);
	expect(host.getAttribute('aria-disabled')).toBe('true');
	expect(host.hasAttribute('aria-invalid')).toBe(false);
	await expectFocusOnFailed(root, host);
	expect(document.activeElement).toBe(host);
});

test('a load that something else started and that succeeds enables the field, withdraws its fact and leaves the host as a control that never failed', async () => {
	const { form, host } = await mount();
	const facts = watchFacts(form);
	network.online = true;

	await loadLazyElements([flakyCombobox]);

	await expectRecovered(form, host, facts);
	expect(fieldOf(host).readOnly).toBe(false);

	const never = document.createElement('div');
	document.body.append(never);
	onTestFinished(() => never.remove());
	createRoot(never).render(FormRenderer({ config: engine.validateForm(config), engine }));
	await expect.poll(() => never.querySelector<HTMLElement>(`${COMBOBOX_TAG}[data-rui-control]`)).toBeTruthy();

	const controlAttributes = (element: HTMLElement) =>
		['data-rui-control', 'tabindex', 'role', 'aria-disabled', 'data-se-load-failed'].map(
			(name) => [name, element.getAttribute(name)] as const,
		);
	expect(controlAttributes(host)).toEqual(controlAttributes(never.querySelector<HTMLElement>(COMBOBOX_TAG)!));
});
