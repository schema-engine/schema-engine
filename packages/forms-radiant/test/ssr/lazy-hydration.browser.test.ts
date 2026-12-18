import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormInstanceElement } from '@/components/form-instance.script';
import { FormStepElement } from '@/components/form-step';
import { ConstraintElement } from '@/components/internals/constraint-element';
import { FormRendererElement } from '@/components/internals/form-renderer.script';
import { FormFieldElement } from '@/elements/form-field';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { lazySchemaFormRegistrations } from '@/registrations/lazy';

/**
 * The chunk of the combobox, held back until the test lets it go: the module of the widget resolves only after
 * `release`, as a slow network would deliver it. Nothing here imports that module, so `se-combobox` stays undefined
 * until the lazy registration loads it. The page imports the host modules the package root imports for their effect
 * and no `FormRenderer`, as a client that binds the engine of a server-rendered form does; the root itself would import
 * the eager registrations, and so the gated module.
 */
const chunk = vi.hoisted(() => {
	const state = { requested: false, release: () => {} };
	const gate = new Promise<void>((resolve) => {
		state.release = resolve;
	});
	return { state, gate };
});

vi.mock('@/elements/inputs/form-combobox', async (importOriginal) => {
	chunk.state.requested = true;
	await chunk.gate;
	return importOriginal();
});

const hosts = [FormRendererElement, FormInstanceElement, FormStepElement, ConstraintElement, FormFieldElement];

test('a combobox the server rendered keeps its markup while the chunk is on its way and upgrades when it arrives', async () => {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const app = document.createElement('div');
	app.innerHTML = inject('ssrChoiceHtml');
	const renderer = app.querySelector<FormRendererElement>('se-form-renderer')!;
	renderer.engine = createRadiantFormEngine({ elements: lazySchemaFormRegistrations });
	const serverInput = app.querySelector<HTMLInputElement>('se-combobox [data-combobox-input]')!;
	document.body.append(app);
	onTestFinished(() => app.remove());

	await expect.poll(() => chunk.state.requested).toBe(true);
	expect(customElements.get('se-combobox')).toBeUndefined();
	expect(serverInput.value).toBe('Support');
	expect(app.querySelector('se-combobox [data-combobox-input]')).toBe(serverInput);

	chunk.state.release();

	await expect.poll(() => customElements.get('se-combobox')).toBeDefined();
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container?.getSnapshot().values).toMatchObject({ team: 'support' });

	form.container!.setValue('team', 'news');

	await expect.poll(() => serverInput.value).toBe('News');
	expect(app.querySelector('se-combobox [data-combobox-input]')).toBe(serverInput);
});
