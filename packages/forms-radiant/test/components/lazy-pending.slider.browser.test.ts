import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/slider';
import { userEvent } from 'vitest/browser';
import { expect, inject, onTestFinished, test } from 'vitest';
import { SliderElementContract } from '@schema-engine/forms/default-elements';
import { FormController } from '@/adapters/radiant/controller';
import type { FormRendererElement } from '@/components/internals/form-renderer.script';
import { SubmitButtonElementRegistration } from '@/elements/actions/submit-button.registration';
import { FormSlider, SLIDER_TAG } from '@/elements/inputs/form-slider.view';
import { lazyRender } from '@/lib/lazy-element';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { fieldOf, hosts } from './lazy-failure.support';

/**
 * A slider whose host is not defined yet, in a page that already defines Radiant UI's own slider: the control the server
 * printed inside the host is alive and would take a drag or an arrow key that the form never reads.
 */
const gate = { release: () => {} };
const slider = {
	...SliderElementContract,
	render: lazyRender(SLIDER_TAG, () => gateOpened.then(() => import('@/elements/inputs/form-slider')), FormSlider),
};
const gateOpened = new Promise<void>((resolve) => {
	gate.release = resolve;
});
const engine = createRadiantFormEngine({ elements: [slider, SubmitButtonElementRegistration] });

test('a server-rendered slider takes no arrow key while its host is pending, shows the value it had, and submits it once the host is defined', async () => {
	expect(hosts.every((host) => customElements.getName(host) !== null)).toBe(true);
	const app = document.createElement('div');
	app.innerHTML = inject('ssrSliderHtml');
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = engine;
	document.body.append(app);
	onTestFinished(() => app.remove());
	const form = new FormController(app.querySelector('rui-form')!);
	const host = app.querySelector<HTMLElement>(SLIDER_TAG)!;
	const thumb = host.querySelector<HTMLElement>('[role=slider]')!;
	await expect.poll(() => fieldOf(host).readOnly).toBe(true);
	expect(thumb.getAttribute('aria-valuenow')).toBe('4');

	thumb.focus();
	await userEvent.keyboard('{ArrowRight}{ArrowRight}');

	expect(thumb.getAttribute('aria-valuenow')).toBe('4');

	gate.release();

	await expect.poll(() => customElements.get(SLIDER_TAG)).toBeDefined();
	await expect.poll(() => fieldOf(host).readOnly).toBe(false);
	expect(form.container!.getSnapshot().values).toMatchObject({ volume: 4 });
	expect(host.querySelector('[role=slider]')!.getAttribute('aria-valuenow')).toBe('4');
	await userEvent.keyboard('{ArrowRight}');
	await expect.poll(() => form.container!.getSnapshot().values).toMatchObject({ volume: 5 });
});
