import { expect } from 'vitest';
import { findFieldControl } from '@ecopages/radiant-ui/form';
import { createRoot } from '@ecopages/jsx/client';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import type { FormFieldElement } from '@/elements/form-field';
import { FormController } from '@/adapters/radiant/controller';

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

/** Renders one element in a one-step form that validates on blur, and waits for its field to be ready. */
export async function mountField(element: Record<string, unknown>) {
	const host = document.createElement('div');
	document.body.append(host);
	const config = {
		id: 'controls',
		validationMode: 'onBlur',
		steps: [{ id: 'main', title: 'Main', elements: [element] }],
	};
	createRoot(host).render(FormRenderer({ config: engine.validateForm(config), engine }));
	await expect.poll(() => host.querySelector('se-field')).toBeTruthy();
	const field = host.querySelector('se-field') as FormFieldElement;
	await expect.poll(() => new FormController(field).container).toBeTruthy();
	return { host, field };
}

/** The name a control carries: its `name` property, which a host sets without an attribute, or its attribute. */
function nameOf(control: HTMLElement): string {
	const own = Reflect.get(control, 'name');
	return typeof own === 'string' && own ? own : (control.getAttribute('name') ?? '');
}

/** Whether a field around a control named `name` is rendered: the control carries the name, the field has none. */
export function hasFieldOf(root: ParentNode, name: string): boolean {
	return [...root.querySelectorAll<FormFieldElement>('se-field')].some((candidate) => {
		const control = findFieldControl(candidate);
		return control !== null && nameOf(control) === name;
	});
}

/** The field around the control named `name`; throws when there is none. */
export function fieldOf(root: ParentNode, name: string): FormFieldElement {
	const field = [...root.querySelectorAll<FormFieldElement>('se-field')].find((candidate) => {
		const control = findFieldControl(candidate);
		return control !== null && nameOf(control) === name;
	});
	if (!field) throw new Error(`Expected a field around a control named ${name}`);
	return field;
}

/** Whether the control a field wraps is disabled: the state lives on the control, not on the field. */
export function isFieldDisabled(field: FormFieldElement): boolean {
	const control = findFieldControl(field);
	return control instanceof HTMLInputElement && control.disabled;
}

/** The form container a host belongs to; throws when the host has none yet. */
export function containerOf(host: HTMLElement) {
	const { container } = new FormController(host);
	if (!container) throw new Error('Expected a form container');
	return container;
}
