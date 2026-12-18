import '@ecopages/radiant/client/install-hydrator';
import { userEvent } from 'vitest/browser';
import { expect, inject, onTestFinished, test, vi } from 'vitest';
import { SliderElementContract } from '@schema-engine/forms/default-elements';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer.script';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { FormSlider, SLIDER_TAG } from '@/elements/inputs/form-slider.view';
import { feedInstanceCallbacks } from '@/lib/instance-callbacks';
import { lazyRender } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { fieldOf, hosts } from './lazy-failure.support';

/**
 * A server-rendered slider whose host is pending in a page that has not defined Radiant UI's own slider yet: the inner
 * slider upgrades while the hold is on, and must take no input from then on.
 */
const opened = Promise.withResolvers<void>();
const elements = [
	{
		...SliderElementContract,
		render: lazyRender(
			SLIDER_TAG,
			() => opened.promise.then(() => import('@/elements/inputs/form-slider')),
			FormSlider,
		),
	},
	SubmitButtonElementRegistration,
];
const engine = createRadiantFormEngine({ elements });

test('a slider that upgrades inside a pending host takes no arrow key, and the value it had is submitted once the host is defined', async () => {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	expect(customElements.get('rui-slider')).toBeUndefined();
	const submitted = vi.fn();
	const app = document.createElement('div');
	app.innerHTML = inject('ssrSliderHtml');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = engine;
	feedInstanceCallbacks(app.querySelector('se-form-instance')!, { onSubmit: submitted });
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	const host = app.querySelector<HTMLElement>(SLIDER_TAG)!;
	await expect.poll(() => fieldOf(host).readOnly).toBe(true);

	await import('@ecopages/radiant-ui/slider');
	await expect.poll(() => host.querySelector('rui-slider')?.matches(':defined')).toBe(true);
	const thumb = host.querySelector<HTMLElement>('[role=slider]')!;
	thumb.focus();
	await userEvent.keyboard('{ArrowRight}{ArrowRight}');

	expect(thumb.getAttribute('aria-valuenow')).toBe('4');

	opened.resolve();

	await expect.poll(() => customElements.get(SLIDER_TAG)).toBeDefined();
	await expect.poll(() => fieldOf(host).readOnly).toBe(false);
	await expect.poll(() => form.container!.getSnapshot().errors['volume']).toBeUndefined();
	app.querySelector('form')!.requestSubmit();
	await expect.poll(() => submitted.mock.calls.length).toBe(1);
	expect(submitted).toHaveBeenCalledWith(expect.objectContaining({ volume: 4 }), expect.anything());
	thumb.focus();
	await userEvent.keyboard('{ArrowRight}');
	await expect.poll(() => form.container!.getSnapshot().values).toMatchObject({ volume: 5 });
});
