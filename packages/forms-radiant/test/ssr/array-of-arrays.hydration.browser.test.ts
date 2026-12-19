import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRendererElement } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';

const names = (root: ParentNode) => [...root.querySelectorAll('input')].map((input) => input.name);

const click = (root: ParentNode, text: string) =>
	[...root.querySelectorAll('button')].find((button) => button.textContent?.includes(text))!.click();

test('a hydrated array of arrays appends an array, and its cells are named as the server named them', async () => {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrArrayOfArraysHtml').replaceAll('<\\/script>', '</script>');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createRadiantFormEngine({
		elements: schemaFormRegistrations,
	});
	expect(names(app)).toEqual(['matrix.0.0']);
	onTestFinished(() => app.remove());
	document.body.append(app);
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	const container = containerOf(form.host);

	click(app, 'Add row');
	await expect.poll(() => container.getSnapshot().values).toEqual({ matrix: [['a'], []] });
	await expect.poll(() => names(app)).toEqual(['matrix.0.0']);

	click(app.querySelectorAll('[data-se-row-id]')[0]!.parentElement!, 'Add cell');
	await expect.poll(() => names(app)).toEqual(['matrix.0.0', 'matrix.0.1']);
});
