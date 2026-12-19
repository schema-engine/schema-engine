import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

const disabled = (root: ParentNode) =>
	[
		...root.querySelectorAll<HTMLButtonElement | HTMLInputElement>(
			'.se-form-array__add, .se-form-array__remove, input[name="code"]',
		),
	].map((control) => control.disabled);

test('what a server-rendered skipped step printed disabled is released when the step shows unlocked', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrSkippedStepHtml').replaceAll('<\\/script>', '</script>');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
	});
	onTestFinished(() => app.remove());
	document.body.append(app);
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await expect.poll(() => disabled(app)).toEqual([true, true, true]);

	containerOf(form.host).setValue('mode', 'open');

	await expect.poll(() => disabled(app)).toEqual([false, false, false]);
});
