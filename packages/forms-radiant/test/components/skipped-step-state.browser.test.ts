import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { skippedStepConfig, skippedStepDefaults } from '../support/skipped-step-form';
import { containerOf } from './mount-field';

const disabled = (root: ParentNode) =>
	[
		...root.querySelectorAll<HTMLButtonElement | HTMLInputElement>(
			'.se-form-array__add, .se-form-array__remove, input[name="code"]',
		),
	].map((control) => control.disabled);

test('what a skipped step disabled at first render is released when the step shows unlocked', async () => {
	const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	root.render(
		FormRenderer({ config: engine.validateForm(skippedStepConfig), engine, defaultValues: skippedStepDefaults }),
	);
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await expect.poll(() => disabled(host)).toEqual([true, true, true]);

	containerOf(form.host).setValue('mode', 'open');

	await expect.poll(() => disabled(host)).toEqual([false, false, false]);
});
