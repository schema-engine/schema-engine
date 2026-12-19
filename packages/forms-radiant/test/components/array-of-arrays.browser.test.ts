import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { arrayOfArraysConfig, arrayOfArraysDefaults } from '../support/array-of-arrays-form';
import { containerOf } from './mount-field';

test('adding a row to an array of arrays adds an empty array', async () => {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	root.render(
		FormRenderer({
			config: engine.validateForm(arrayOfArraysConfig),
			engine,
			defaultValues: arrayOfArraysDefaults,
		}),
	);
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await expect.poll(() => host.querySelector('input')).toBeTruthy();

	[...host.querySelectorAll('button')].find((button) => button.textContent?.includes('Add row'))!.click();

	await expect.poll(() => containerOf(form.host).getSnapshot().values).toEqual({ matrix: [['a'], []] });
});
