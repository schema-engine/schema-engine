import '@ecopages/radiant/client/install-hydrator';
import './radiant-ui-layer-order.css';
import '@/index.css';
import { afterEach, expect, test } from 'vitest';
import { createRoot } from '@ecopages/jsx/client';
import type { FormConfigView } from '@schema-engine/forms';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

/**
 * @remarks
 * Loads Radiant UI under the order statement the README gives, so its rules sit in `components`, after
 * `schema-engine`: a rule of this package on a Radiant UI component wins only while it stays unlayered.
 */
const engine = createRadiantFormEngine({ elements: [...schemaFormRegistrations] });
let cleanup: (() => void) | undefined;
afterEach(() => {
	cleanup?.();
	cleanup = undefined;
});

async function mount(elements: FormConfigView['steps'][number]['elements']) {
	const host = document.createElement('div');
	host.style.width = '800px';
	document.body.append(host);
	const root = createRoot(host);
	const config = engine.validateForm({ id: 'overrides', steps: [{ id: 'main', title: 'Main', elements }] });
	root.render(FormRenderer({ config, engine }));
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	cleanup = () => {
		root.unmount();
		host.remove();
	};
	return host;
}

test('an OTP slot keeps its own width over the width Radiant UI gives an input', async () => {
	const host = await mount([{ $type: 'input-otp', id: 'code', name: 'code', label: 'Code', length: 6 }]);
	await expect.poll(() => host.querySelector('.se-otp__slot')).toBeTruthy();
	expect(getComputedStyle(host.querySelector('.se-otp__slot')!).width).toBe('40px');
});

test('the add button of an array fills its row over the width Radiant UI gives a button', async () => {
	const host = await mount([
		{
			$type: 'arrayElements',
			id: 'people',
			name: 'people',
			label: 'People',
			elements: [{ $type: 'input', id: 'person', name: 'person', label: 'Person' }],
		},
	]);
	await expect.poll(() => host.querySelector('.se-form-array__add')).toBeTruthy();
	const row = host.querySelector('.se-form-array')!.getBoundingClientRect().width;
	expect(host.querySelector('.se-form-array__add')!.getBoundingClientRect().width).toBe(row);
});
