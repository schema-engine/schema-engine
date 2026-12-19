import '@ecopages/radiant/client/install-hydrator';
import { createRoot } from '@ecopages/jsx/client';
import { expect, inject, onTestFinished, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { FormController } from '@/adapters/radiant/controller';
import { FormInstanceElement } from '@/components/form-instance.script';
import { FormStepElement } from '@/components/form-step';
import { ConstraintElement } from '@/components/internals/constraint-element';
import { FormRenderer } from '@/components/internals/form-renderer';
import { FormRendererElement } from '@/components/internals/form-renderer.script';
import { FormFieldElement } from '@/elements/form-field';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { lazySchemaFormRegistrations } from '@/registrations/lazy';

/** The chunk of the lazy widgets, held back until the test lets it go, by the module of the number input. */
const chunk = vi.hoisted(() => {
	const state = { requested: false, release: () => {} };
	const gate = new Promise<void>((resolve) => {
		state.release = resolve;
	});
	return { state, gate };
});

vi.mock('@/elements/inputs/form-number', async (importOriginal) => {
	chunk.state.requested = true;
	await chunk.gate;
	return importOriginal();
});

const hosts = [FormRendererElement, FormInstanceElement, FormStepElement, ConstraintElement, FormFieldElement];

test('a number takes what the form holds when its chunk arrives, rendered by the server or in the browser', async () => {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const engine = createRadiantFormEngine({ elements: lazySchemaFormRegistrations });
	const served = document.createElement('div');
	served.innerHTML = inject('ssrControlValuesHtml');
	served.querySelector<FormRendererElement>('se-form-renderer')!.engine = engine;
	const rendered = document.createElement('div');
	document.body.append(served, rendered);
	onTestFinished(() => {
		served.remove();
		rendered.remove();
	});
	createRoot(rendered).render(
		FormRenderer({
			engine,
			config: engine.validateForm({
				id: 'lazy-number',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [{ $type: 'number', id: 'count', name: 'count', label: 'Count', defaultValue: 3 }],
					},
				],
			}),
		}),
	);
	const input = (app: HTMLElement) => app.querySelector<HTMLInputElement>('se-number input');
	const container = (app: HTMLElement) => new FormController(app.querySelector('rui-form')!).container;
	const serverInput = input(served)!;
	await expect.poll(() => chunk.state.requested).toBe(true);
	await expect.poll(() => container(served) && container(rendered)).toBeTruthy();
	expect(customElements.get('se-number')).toBeUndefined();
	expect(serverInput.value).toBe('3');

	container(served)!.setValue('number', 8);
	container(rendered)!.setValue('count', 9);
	chunk.state.release();

	await expect.poll(() => input(rendered)?.value).toBe('9');
	await expect.poll(() => serverInput.value).toBe('8');
	expect(input(served)).toBe(serverInput);
	expect(container(served)!.getValue('number')).toBe(8);

	await expect.poll(() => serverInput.readOnly).toBe(false);
	await userEvent.fill(serverInput, '7');
	await userEvent.fill(input(rendered)!, '6');

	await expect.poll(() => container(served)!.getValue('number')).toBe(7);
	expect(container(rendered)!.getValue('count')).toBe(6);
});
