import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormRenderer } from '@/components/internals/form-renderer';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { boundInstanceCount } from '@/lib/lazy-element';
import { configWithSubmit, engine, fieldOf, holdNetwork, network } from './lazy-failure.support';

/**
 * A form that leaves the page, as a page of a single-page app does, with no lazy widget on the next page: nothing of
 * the lazy entry keeps it, and it is held again when it comes back.
 */
test('a form instance that leaves the page is let go of with no further lazy render, and held again when it returns', async () => {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	network.online = false;
	const release = holdNetwork();
	onTestFinished(() => release());
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	createRoot(root).render(FormRenderer({ config: engine.validateForm(configWithSubmit), engine }));
	await expect.poll(() => boundInstanceCount()).toBe(1);
	const host = root.querySelector<HTMLElement>(COMBOBOX_TAG)!;
	await expect.poll(() => fieldOf(host).readOnly).toBe(true);

	root.remove();

	await expect.poll(() => boundInstanceCount()).toBe(0);

	document.body.append(root);

	await expect.poll(() => boundInstanceCount()).toBe(1);
	await expect.poll(() => fieldOf(host).readOnly).toBe(true);
	release();
});
