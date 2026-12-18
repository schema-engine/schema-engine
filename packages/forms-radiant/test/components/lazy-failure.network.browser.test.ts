import { createRoot } from '@ecopages/jsx/client';
import { commands } from 'vitest/browser';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { COMBOBOX_TAG, FormCombobox } from '@/elements/inputs/form-combobox.view';
import { ComboboxElementContract } from '@schema-engine/forms/default-elements';
import { lazyRender } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { config, fieldOf, press } from './lazy-failure.support';

/**
 * The retry of a chunk that really failed to arrive: the page's own `import()` of the module, whose first request the
 * browser's network drops, and which the same import then fetches again once the network is back. Nothing here stands in
 * for the importer.
 */
const CHUNK = '**/inputs/form-combobox.tsx*';

const lazyCombobox = {
	...ComboboxElementContract,
	render: lazyRender(COMBOBOX_TAG, () => import('@/elements/inputs/form-combobox'), FormCombobox),
};

const engine = createRadiantFormEngine({ elements: [lazyCombobox] });

test('a chunk whose request the network drops is fetched again by the next press, and the field recovers', async () => {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	await commands.failFirstRequest(CHUNK);
	onTestFinished(() => commands.stopFailingRequests(CHUNK));
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	createRoot(root).render(FormRenderer({ config: engine.validateForm(config), engine }));
	await expect.poll(() => root.querySelector(COMBOBOX_TAG)).toBeTruthy();
	const form = new FormController(root.querySelector('rui-form')!);
	const host = root.querySelector<HTMLElement>(COMBOBOX_TAG)!;

	await expect.poll(() => host.hasAttribute('data-load-failed')).toBe(true);
	expect(await commands.requestsMade(CHUNK)).toBe(1);
	expect(customElements.get(COMBOBOX_TAG)).toBeUndefined();
	await expect.poll(() => form.container).toBeTruthy();
	await expect(form.container!.validate()).resolves.toMatchObject({ outcome: 'invalid' });
	expect(form.container!.getSnapshot().errors['team']).toMatchObject({ type: 'loadFailed' });

	press(root);

	await expect.poll(() => customElements.get(COMBOBOX_TAG)).toBeDefined();
	expect(await commands.requestsMade(CHUNK)).toBe(2);
	await expect.poll(() => host.hasAttribute('data-load-failed')).toBe(false);
	expect(fieldOf(host).readOnly).toBe(false);
	await expect(form.container!.validate()).resolves.toMatchObject({ outcome: 'passed' });
});
