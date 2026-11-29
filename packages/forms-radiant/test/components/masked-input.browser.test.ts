import { afterEach, describe, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { describeMaskedInputBehaviour } from '../../../../test-utils/masked-input-acceptance';
import { containerOf, mountField } from './mount-field';

afterEach(() => document.body.replaceChildren());

const masked = (mask: string, extra: Record<string, unknown> = {}) =>
	({ $type: 'masked-input', id: 'm', name: 'm', label: 'Masked', mask, ...extra }) as const;

async function mount(element: ReturnType<typeof masked>) {
	const mounted = await mountField(element);
	await expect.poll(() => mounted.host.querySelector('se-masked-input input')).toBeTruthy();
	const input = mounted.host.querySelector<HTMLInputElement>('se-masked-input input')!;
	return { ...mounted, input };
}

describe('the masked input on Radiant UI masking', () => {
	test('formats the first keystroke, and the page asks for no mask library', async () => {
		const { input, field } = await mount(masked('00-00'));

		await userEvent.type(input, '1');

		expect(input.value).toBe('1');
		expect(containerOf(field).getValue('m')).toBe('1');
		const requests = performance.getEntriesByType('resource').map((entry) => entry.name);
		expect(requests.filter((name) => /imask/i.test(name))).toEqual([]);
	});

	test.each([
		{ mask: 'aa00 0000', unmask: true, typed: 'es121234', shown: 'es12 1234', value: 'es121234' },
		{
			mask: '(000) 000-0000',
			unmask: false,
			typed: '5551234567',
			shown: '(555) 123-4567',
			value: '(555) 123-4567',
		},
		{ mask: '000-00', unmask: true, typed: '12345', shown: '123-45', value: '12345' },
	])(
		'shows "$shown" and holds "$value" for mask $mask with unmask $unmask',
		async ({ mask, unmask, typed, shown, value }) => {
			const { input, field } = await mount(masked(mask, { unmask }));

			await userEvent.type(input, typed);

			await expect.poll(() => input.value).toBe(shown);
			expect(containerOf(field).getValue('m')).toBe(value);
		},
	);

	test('keeps every digit and the caret when one is typed in the middle', async () => {
		const { input, field } = await mount(masked('(000) 000-0000'));
		await userEvent.type(input, '5551234567');
		input.setSelectionRange('(55'.length, '(55'.length);

		await userEvent.keyboard('9');

		await expect.poll(() => input.value).toBe('(559) 512-3456');
		expect(input.selectionStart).toBe('(559'.length);
		expect(containerOf(field).getValue('m')).toBe('(559) 512-3456');
	});

	test('shows a value written from code through the mask, in both modes', async () => {
		const unmasked = await mount(masked('000-00', { unmask: true }));
		containerOf(unmasked.field).setValue('m', '12345');
		await expect.poll(() => unmasked.input.value).toBe('123-45');
		document.body.replaceChildren();

		const plain = await mount(masked('00-00'));
		containerOf(plain.field).setValue('m', '1234');
		await expect.poll(() => plain.input.value).toBe('12-34');
	});

	test('holds no placeholder character in the value, whatever the mask shows', async () => {
		const { input, field } = await mount(masked('(000) 000-0000'));
		await userEvent.type(input, '55');

		expect(input.placeholder).toBe('(___) ___-____');
		expect(containerOf(field).getValue('m')).toBe('(55');
	});

	test('takes an authored placeholder, inputMode and definitions', async () => {
		const { input, field } = await mount(
			masked('XX-00', { placeholder: 'AB-12', inputMode: 'text', definitions: { X: '[A-F]' } }),
		);

		await userEvent.type(input, 'G1A2B34');

		await expect.poll(() => input.value).toBe('AB-34');
		expect(input.placeholder).toBe('AB-12');
		expect(input.getAttribute('inputmode')).toBe('text');
		expect(containerOf(field).getValue('m')).toBe('AB-34');
	});
});

describeMaskedInputBehaviour('Forms Radiant', async ({ mask, definitions, unmask, defaultValue }) => {
	const { input, field, host } = await mount(masked(mask, { unmask, definitions, defaultValue }));
	const value = () => (containerOf(field).getValue('m') as string | undefined) ?? '';
	const reported: string[] = [];
	const element = host.querySelector<HTMLElement & { value: string }>('se-masked-input')!;
	element.addEventListener('input', (event) => {
		if (event.target === element) reported.push(element.value);
	});
	return { input, value, reports: () => reported };
});
