import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { containerOf, mountField } from './mount-field';

afterEach(() => document.body.replaceChildren());

test.each([
	['input', {}],
	['textarea', {}],
	['number', {}],
	['masked-input', { mask: '0000' }],
])('a read-only %s takes no typing', async ($type, extra) => {
	const { host, field } = await mountField({ $type, id: 'f', name: 'f', label: 'F', readOnly: true, ...extra });
	const control = host.querySelector<HTMLInputElement | HTMLTextAreaElement>('input:not([type="hidden"]), textarea')!;

	await expect.poll(() => control.readOnly).toBe(true);
	await userEvent.type(control, '12');

	expect(control.value).toBe('');
	expect(containerOf(field).getValue('f') ?? '').toBe('');
});

test('a read-only slider ignores the keyboard and says so to assistive technology', async () => {
	const { host, field } = await mountField({ $type: 'slider', id: 's', name: 's', label: 'S', readOnly: true });
	await expect.poll(() => host.querySelector('[aria-readonly="true"]')).toBeTruthy();
	const thumb = host.querySelector<HTMLElement>('[role="slider"]')!;

	const before = thumb.getAttribute('aria-valuenow');

	thumb.focus();
	await userEvent.keyboard('{ArrowRight}{ArrowRight}');

	expect(thumb.getAttribute('aria-valuenow')).toBe(before);
	expect(containerOf(field).getValue('s')).toBeUndefined();
});
