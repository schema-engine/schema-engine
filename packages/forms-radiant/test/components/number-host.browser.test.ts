import { userEvent } from 'vitest/browser';
import { afterEach, expect, test, vi } from 'vitest';
import { SeNumber } from '@/elements/inputs/form-number';
import { containerOf, mountField } from './mount-field';

afterEach(() => document.body.replaceChildren());

async function mountNumber(element: Record<string, unknown> = {}) {
	const { host, field } = await mountField({ $type: 'number', id: 'n', name: 'n', label: 'N', ...element });
	await expect.poll(() => host.querySelector('se-number input')).toBeTruthy();
	return { host, field, input: host.querySelector<HTMLInputElement>('se-number input')! };
}

test.each([
	['a number off the step grid', '1.5', 'stepMismatch'],
	['text that is not a number', '1e', 'badInput'],
])('%s reaches the container as the fact of the input', async (_case, typed, type) => {
	const { host, input } = await mountNumber({ step: 1 });
	const reported = vi.spyOn(containerOf(host.querySelector('rui-form')!), 'reportNative');

	await userEvent.type(input, typed);
	host.querySelector('form')!.requestSubmit();

	await expect
		.poll(() =>
			reported.mock.calls
				.map(([facts]) => facts['n']?.type)
				.filter(Boolean)
				.at(-1),
		)
		.toBe(type);
});

test('a value written before the control is rendered is the number it shows', async () => {
	const host = document.createElement('se-number') as SeNumber;
	expect(host).toBeInstanceOf(SeNumber);
	host.value = 7;

	document.body.append(host);

	await expect.poll(() => host.querySelector<HTMLInputElement>('input')?.value).toBe('7');
	expect(host.value).toBe(7);
});
