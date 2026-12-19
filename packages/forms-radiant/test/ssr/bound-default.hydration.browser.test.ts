import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormInstanceElement } from '@/components/form-instance.script';
import { FormStepElement } from '@/components/form-step';
import { ConstraintElement } from '@/components/internals/constraint-element';
import { FormRendererElement } from '@/components/internals/form-renderer.script';
import { FormFieldElement } from '@/elements/form-field';
import { createBoundDefaultEngine } from './bound-default-hydration';

/** The host modules the package root imports for their effect, as a client that binds the engine of a server-rendered form has them. */
const hosts = [FormRendererElement, FormInstanceElement, FormStepElement, ConstraintElement, FormFieldElement];

test('the server prints a derived default as the value, and the client keeps following it', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrBoundDefaultHtml');
	const field = () => app.querySelector<HTMLInputElement>('input[name="years"]')!;
	expect(field().getAttribute('value')).toBe('25');

	const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
	renderer.engine = createBoundDefaultEngine();
	document.body.append(app);
	onTestFinished(() => app.remove());

	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container?.getSnapshot().values).toMatchObject({ age: 40, years: 25 });
	expect(form.container!.getSnapshot().dirty).toEqual({});
	expect(field().value).toBe('25');

	form.container!.setValue('age', 50);
	await expect.poll(() => field().value).toBe('15');
	expect(form.container!.getSnapshot().dirty.years).toBeUndefined();
});
