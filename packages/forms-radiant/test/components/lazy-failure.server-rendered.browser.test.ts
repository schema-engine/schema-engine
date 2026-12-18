import { expect, inject, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer.script';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import {
	engine,
	silentEngine,
	expectFailed,
	expectFocusOnFailed,
	expectRetriedThenRecovered,
	hosts,
	watchFacts,
} from './lazy-failure.support';

/** The form a server rendered, bound to an engine whose combobox chunk is out of reach. */
async function mount(using = engine) {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	const app = document.createElement('div');
	app.innerHTML = inject('ssrChoiceHtml');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = using;
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	const host = app.querySelector<HTMLElement>(COMBOBOX_TAG)!;
	await expectFailed(form, host);
	return { app, form, host, error };
}

test('a combobox the server rendered whose chunk fails stays focusable and readable, takes no input, and holds its field failed', async () => {
	const { app, host, error } = await mount();

	const control = host.querySelector<HTMLInputElement>('[data-combobox-input]')!;
	expect(control.getAttribute('aria-readonly')).toBe('true');
	expect(host.hasAttribute('aria-disabled')).toBe(false);
	await expectFocusOnFailed(app, host);
	expect(control.getAttribute('aria-invalid')).toBe('true');
	expect(error).toHaveBeenCalled();
});

test('a form that is reset keeps its failed field failed', async () => {
	const { form } = await mount();

	form.container!.reset();

	await expect.poll(async () => (await form.container!.validate()).outcome).toBe('invalid');
	expect(form.container!.getSnapshot().errors['team']).toMatchObject({ type: 'loadFailed' });
});

test('a failed host that leaves the page takes its fact with it', async () => {
	const { form, host } = await mount();
	const facts = watchFacts(form);

	host.closest('se-field')!.remove();

	await expect.poll(() => facts).toHaveBeenCalledWith({ team: null });
});

test('with no formatIssue the failed field is unavailable and focusable but has no words', async () => {
	const { app, host } = await mount(silentEngine);

	app.querySelector('form')!.requestSubmit();

	await expect.poll(() => host.contains(document.activeElement)).toBe(true);
	expect(host.closest('se-field')!.querySelector('[data-rui-field-error]')?.textContent?.trim() ?? '').toBe('');
});

test('a press while offline tries again, and a press once the chunk can load enables the field and withdraws its fact', async () => {
	const { app, form, host } = await mount();

	await expectRetriedThenRecovered(form, host, app);
});
