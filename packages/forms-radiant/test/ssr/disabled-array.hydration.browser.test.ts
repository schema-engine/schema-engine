import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

const buttons = (root: ParentNode) =>
	[...root.querySelectorAll<HTMLButtonElement>('.se-form-array__add, .se-form-array__remove')].map(
		(button) => button.disabled,
	);

test('the buttons of a server-rendered disabled array are released with the constraint and disabled with it again', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrDisabledArrayHtml').replaceAll('<\\/script>', '</script>');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
	});
	expect(buttons(app)).not.toContain(false);
	onTestFinished(() => app.remove());
	document.body.append(app);
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	const container = containerOf(form.host);

	container.setValue('mode', '');
	await expect.poll(() => buttons(app)).toEqual([false, false, false, false]);

	container.setValue('mode', 'lock');
	await expect.poll(() => buttons(app)).toEqual([true, true, true, true]);
});
