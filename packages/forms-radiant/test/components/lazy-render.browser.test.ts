import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { lazySchemaFormRegistrations } from '@/registrations/lazy';

/**
 * The chunk of the combobox, held back until the test lets it go. Nothing here imports that module, so `se-combobox`
 * stays undefined until the lazy registration loads it.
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

const engine = createRadiantFormEngine({ elements: lazySchemaFormRegistrations });

const config = {
	id: 'lazy-render',
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'name', name: 'name', label: 'Name' },
				{
					$type: 'combobox',
					id: 'team',
					name: 'team',
					label: 'Team',
					options: [
						{ value: 'news', label: 'News' },
						{ value: 'support', label: 'Support' },
					],
					defaultValue: 'support',
				},
			],
		},
	],
};

test('a form rendered on the client shows its eager fields and the label of a lazy one at once, and the widget when its chunk arrives', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	onTestFinished(() => host.remove());

	createRoot(host).render(FormRenderer({ config: engine.validateForm(config), engine }));

	await expect.poll(() => host.querySelectorAll('se-field').length).toBe(2);
	await expect.poll(() => chunk.state.requested).toBe(true);
	const pending = host.querySelector('se-combobox')!;
	expect(pending.matches(':not(:defined)')).toBe(true);
	expect(host.querySelector('label[for="team"]')?.textContent).toContain('Team');
	expect(pending.querySelector('rui-combobox')).toBeNull();

	chunk.state.release();

	await expect.poll(() => pending.querySelector('[data-combobox-input]')).toBeTruthy();
	expect(pending.matches(':defined')).toBe(true);
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	expect(form.container!.getSnapshot().values).toMatchObject({ team: 'support' });
	await expect.poll(() => pending.querySelector<HTMLInputElement>('[data-combobox-input]')?.value).toBe('Support');

	form.container!.setValue('team', 'news');

	await expect.poll(() => pending.querySelector<HTMLInputElement>('[data-combobox-input]')?.value).toBe('News');
});
