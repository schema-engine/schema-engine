import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormInstanceElement } from '@/components/form-instance.script';
import { FormStepElement } from '@/components/form-step';
import { ConstraintElement } from '@/components/internals/constraint-element';
import { FormRendererElement } from '@/components/internals/form-renderer.script';
import { FormFieldElement } from '@/elements/form-field';
import { createBoundHydrationEngine } from './bound-props-hydration';

/** The host modules the package root imports for their effect, as a client that binds the engine of a server-rendered form has them. */
const hosts = [FormRendererElement, FormInstanceElement, FormStepElement, ConstraintElement, FormFieldElement];

test('a bound element the server printed keeps its markup, then follows what is typed', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrBoundHtml');
	const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
	renderer.engine = createBoundHydrationEngine();
	document.body.append(app);
	onTestFinished(() => app.remove());

	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const output = () => app.querySelector<HTMLElement>('output[data-case="sync"]');
	expect(output()?.textContent).toBe('ABC');
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container?.getSnapshot().values).toMatchObject({ word: 'abc' });

	form.container!.setValue('word', 'typed');
	await expect.poll(() => output()?.textContent).toBe('TYPED');
});

test('a bound element that is hidden when the page hydrates shows the result of now once it shows', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrBoundHtml');
	const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
	renderer.engine = createBoundHydrationEngine();
	const errors = vi.spyOn(console, 'error');
	document.body.append(app);
	onTestFinished(() => {
		app.remove();
		errors.mockRestore();
	});

	const veiled = () => app.querySelector<HTMLElement>('output[data-case="veiled"]');
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container?.getSnapshot().values).toMatchObject({ word: 'abc', veil: 'on' });
	await expect.poll(() => veiled()?.checkVisibility() ?? false).toBe(false);
	form.container!.setValue('word', 'typed');

	form.container!.setValue('veil', '');

	await expect.poll(() => veiled()?.checkVisibility()).toBe(true);
	expect(veiled()?.textContent).toBe('TYPED');
	expect(app.querySelectorAll('output[data-case="veiled"]')).toHaveLength(1);
	expect(errors).not.toHaveBeenCalled();
});
