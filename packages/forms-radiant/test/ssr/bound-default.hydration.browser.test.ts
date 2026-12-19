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

/** The server's markup with the client's engine, after `before` has run over it, as a visitor acts before the hosts upgrade. */
function hydrate(before: (app: HTMLElement) => void = () => {}) {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrBoundDefaultHtml');
	before(app);
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createBoundDefaultEngine();
	document.body.append(app);
	onTestFinished(() => app.remove());
	const field = () => app.querySelector<HTMLInputElement>('input[name="years"]')!;
	return { app, field, form: new FormController(app.querySelector('rui-form')!) };
}

test('the server prints a derived default as the value, and the client keeps following it', async () => {
	let printed: string | null = null;
	const { field, form } = hydrate((app) => {
		printed = app.querySelector('input[name="years"]')!.getAttribute('value');
	});
	expect(printed).toBe('25');
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	await expect.poll(() => form.container?.getSnapshot().values).toMatchObject({ age: 40, years: 25 });
	expect(form.container!.getSnapshot().dirty).toEqual({});
	expect(field().value).toBe('25');

	form.container!.setValue('age', 50);
	await expect.poll(() => field().value).toBe('15');
	expect(form.container!.getSnapshot().dirty.years).toBeUndefined();
});

test("a value typed into the server markup is the visitor's, and the derivation does not replace it", async () => {
	const { field, form } = hydrate((app) => {
		app.querySelector<HTMLInputElement>('input[name="years"]')!.value = '7';
	});
	await expect.poll(() => form.container?.getSnapshot().values.years).toBe(7);
	expect(form.container!.getSnapshot().dirty.years).toBe(true);

	form.container!.setValue('age', 50);
	await new Promise((resolve) => setTimeout(resolve, 100));
	expect(field().value).toBe('7');
	expect(form.container!.getSnapshot().values.years).toBe(7);
});
