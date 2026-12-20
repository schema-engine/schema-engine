import { createRoot } from '@ecopages/jsx/client';
import type { FormRuntime } from '@schema-engine/forms';
import { expect, onTestFinished, test, vi } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import type { FormInstanceElement } from '@/components/form-instance.script';
import { COMBOBOX_TAG } from '@/elements/inputs/form-combobox.view';
import { configWithSubmit, engine, fieldOf, holdNetwork, network } from './lazy-failure.support';

/**
 * A runtime the page hears of as soon as its form binds again, which a subscriber may submit at once: the lazy field of
 * that form is held by then, in the container the runtime is about to use.
 */
test('a check or a submit made by a runtime subscriber when the form binds again sees the field whose chunk is on its way as held', async () => {
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	onTestFinished(() => error.mockRestore());
	network.online = false;
	const release = holdNetwork();
	onTestFinished(() => release());
	const submitted = vi.fn();
	const root = document.createElement('div');
	document.body.append(root);
	onTestFinished(() => root.remove());
	createRoot(root).render(
		FormRenderer({
			config: engine.validateForm(configWithSubmit),
			engine,
			onSubmit: (values: unknown) => {
				submitted(values);
			},
		}),
	);
	await expect.poll(() => root.querySelector(COMBOBOX_TAG)).toBeTruthy();
	const form = new FormController(root.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	await expect.poll(() => fieldOf(root.querySelector<HTMLElement>(COMBOBOX_TAG)!).readOnly).toBe(true);
	const outcomes: Promise<string>[] = [];
	const checks: Promise<boolean>[] = [];
	let first: FormRuntime | undefined;
	onTestFinished(
		form.watchRuntime((next) => {
			first ??= next;
			if (!next || next === first) return;
			checks.push(next.container.checkValidity());
			outcomes.push(next.submit());
		}),
	);

	root.querySelector<FormInstanceElement>('se-form-instance')!.defaultValues = { team: 'news' };

	await expect.poll(() => outcomes.length).toBe(1);
	await expect(checks[0]).resolves.toBe(false);
	await expect(outcomes[0]).resolves.toBe('invalid');
	expect(submitted).not.toHaveBeenCalled();
	release();
});
