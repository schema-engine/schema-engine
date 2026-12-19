import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/combobox';
import type { RadiantElement } from '@ecopages/radiant';
import { expect, inject, onTestFinished, test } from 'vitest';
import type { ElementRegistrationConstraint } from '@schema-engine/forms';
import { ComboboxElementContract } from '@schema-engine/forms/default-elements';
import { FormController } from '@/adapters/radiant/controller';
import { FormInstanceElement } from '@/components/form-instance.script';
import { FormStepElement } from '@/components/form-step';
import { ConstraintElement } from '@/components/internals/constraint-element';
import { FormRendererElement } from '@/components/internals/form-renderer.script';
import { FormFieldElement } from '@/elements/form-field';
import { COMBOBOX_TAG, FormCombobox } from '@/elements/inputs/form-combobox.view';
import { lazyRender } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { lazySchemaFormRegistrations } from '@/registrations/lazy';

/**
 * A page that defines Radiant UI's combobox before the form binds, and whose combobox host is a lazy widget that
 * arrives after the visitor picked twice: once before the form bound, once while the host was pending.
 */
const opened = Promise.withResolvers<void>();
const load = () => opened.promise.then(() => import('@/elements/inputs/form-combobox'));
const elements: readonly ElementRegistrationConstraint[] = [
	...lazySchemaFormRegistrations,
	{ ...ComboboxElementContract, render: lazyRender(COMBOBOX_TAG, load, FormCombobox) },
];
const engine = createRadiantFormEngine({ elements });

const hosts = [FormRendererElement, FormInstanceElement, FormStepElement, ConstraintElement, FormFieldElement];

const part = (root: ParentNode, name: string, selector: string) =>
	root.querySelector<HTMLElement>(`[name="${name}"][data-rui-control] ${selector}`)!;

function pick(root: ParentNode, name: string, value: string): void {
	part(root, name, '[data-combobox-trigger]').click();
	part(root, name, `[role="option"][data-value="${value}"]`).click();
}

test('a pick in an upgraded combobox reaches the form once its lazy host arrives, and not before', async () => {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const app = document.createElement('div');
	app.innerHTML = inject('ssrStagedBuiltInHtml');
	document.body.append(app);
	onTestFinished(() => app.remove());
	await Promise.all(
		[...app.querySelectorAll<RadiantElement>('rui-combobox')].map((control) => control.updateComplete),
	);

	pick(app, 'team', '1');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = engine;
	const form = new FormController(app.querySelector('rui-form')!);
	const field = () => app.querySelector<FormFieldElement>('se-field:has([name="open"])')!;
	await expect.poll(() => field().readOnly).toBe(true);
	pick(app, 'open', '2');

	expect(form.container!.getSnapshot().values).toMatchObject({ team: 3 });
	expect(form.container!.getSnapshot().values).not.toHaveProperty('open');
	expect(form.container!.getSnapshot().dirty).toEqual({});

	opened.resolve();

	await expect.poll(() => form.container!.getSnapshot().values).toMatchObject({ team: 1, open: 2 });
	expect(Object.keys(form.container!.getSnapshot().dirty).toSorted()).toEqual(['open', 'team']);
	expect((part(app, 'team', '[data-combobox-input]') as HTMLInputElement).value).toBe('One');
	expect((part(app, 'open', '[data-combobox-input]') as HTMLInputElement).value).toBe('Two');
});
