import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/select';
import { expect, inject, onTestFinished, test } from 'vitest';
import type { RadiantElement } from '@ecopages/radiant';
import { FormFieldElement } from '@/elements/form-field';

test('a read-only field shows the printed choice once its host arrives, with no engine to say otherwise', async () => {
	expect(customElements.getName(FormFieldElement)).not.toBeNull();
	const app = document.createElement('div');
	app.innerHTML = inject('ssrReadOnlyStagedBuiltInHtml');
	document.body.append(app);
	onTestFinished(() => app.remove());
	const host = app.querySelector<HTMLElement>('se-select[name="one"]')!;
	const control = host.querySelector<RadiantElement>('rui-select')!;
	await control.updateComplete;
	host.querySelector<HTMLElement>('[data-select-trigger]')!.click();
	host.querySelector<HTMLElement>('[role="option"][data-value="3"]')!.click();
	expect(customElements.get('se-select')).toBeUndefined();

	await import('@/elements/inputs/form-select');
	await new Promise((resolve) => setTimeout(resolve, 300));

	expect(host.querySelector('[data-select-value]')!.textContent).toBe('Two');
});
