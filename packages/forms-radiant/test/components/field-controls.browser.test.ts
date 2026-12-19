import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { selectFieldState } from '@schema-engine/forms/state-container';
import { containerOf, mountField as mount } from './mount-field';

afterEach(() => document.body.replaceChildren());

const masked = { $type: 'masked-input', id: 'zip', name: 'zip', label: 'Zip code', mask: '000-00' } as const;
const otp = { $type: 'input-otp', id: 'code', name: 'code', label: 'Verification code', length: 6 } as const;

test('a required masked input carries its label and ARIA on the visible input', async () => {
	const { host } = await mount({ ...masked, label: 'Mobile', rules: [{ $type: 'required', message: 'Required' }] });
	await userEvent.click(host.querySelector('se-masked-input input')!);
	await userEvent.tab();

	const input = page.getByRole('textbox', { name: /^Mobile/ });
	await expect.element(input).toBeInTheDocument();
	const element = host.querySelector<HTMLInputElement>('se-masked-input input')!;
	await expect.poll(() => element.getAttribute('aria-invalid')).toBe('true');
	const describedBy = element.getAttribute('aria-describedby')!;
	expect(document.getElementById(describedBy.split(' ').at(-1)!)?.textContent).toBe('Required');
	expect(host.querySelectorAll('se-field input')).toHaveLength(1);
	expect(host.querySelector('se-masked-input')!.hasAttribute('aria-invalid')).toBe(false);
});

test('a masked-input keeps the same input when its field becomes invalid', async () => {
	const selector = 'se-masked-input input';
	const { host } = await mount({ ...masked, rules: [{ $type: 'required', message: 'Required' }] });
	await expect.poll(() => host.querySelector('se-field')?.querySelector(selector)?.id).toBeTruthy();
	const input = host.querySelector<HTMLInputElement>(selector)!;
	input.focus();

	await userEvent.tab();

	await expect.poll(() => input.getAttribute('aria-invalid')).toBe('true');
	expect(host.querySelector(selector)).toBe(input);
});

test('a reset clears the visible masked input', async () => {
	const { host, field } = await mount(masked);
	const input = host.querySelector<HTMLInputElement>('se-masked-input input')!;
	await expect.poll(() => host.querySelector('se-masked-input input')).toBeTruthy();

	await userEvent.type(input, '12345');
	await expect.poll(() => input.value).toBe('123-45');
	expect(containerOf(field).getValue('zip')).toBe('123-45');

	containerOf(field).reset();

	await expect.poll(() => input.value).toBe('');
	expect(containerOf(field).getValue('zip') ?? '').toBe('');
});

test('a reset clears the OTP slots', async () => {
	const { host, field } = await mount(otp);
	const slots = () => Array.from(host.querySelectorAll<HTMLInputElement>('se-input-otp input'));
	await userEvent.type(slots()[0]!, '123');
	await expect
		.poll(() =>
			slots()
				.map((slot) => slot.value)
				.join(''),
		)
		.toBe('123');
	expect(containerOf(field).getValue('code')).toBe('123');

	containerOf(field).reset();

	await expect
		.poll(() =>
			slots()
				.map((slot) => slot.value)
				.join(''),
		)
		.toBe('');
	expect(containerOf(field).getValue('code') ?? '').toBe('');
});

test.each([
	['masked-input', { ...masked, unmask: true }, 'se-masked-input input', '12345', 'zip'],
	['otp', otp, 'se-input-otp input', '123456', 'code'],
] as const)('a %s takes part in native form data', async (_name, element, selector, typed, name) => {
	const { host } = await mount(element);
	const form = host.querySelector('form')!;
	await expect.poll(() => host.querySelector('se-masked-input input, se-input-otp')).toBeTruthy();
	await userEvent.type(host.querySelector<HTMLInputElement>(selector)!, typed);

	await expect.poll(() => new FormData(form).get(name)).toBe(typed);
});

test('a programmatic write reaches the visible masked input and the OTP slots', async () => {
	const masked_ = await mount(masked);
	await expect.poll(() => masked_.host.querySelector('se-masked-input input')).toBeTruthy();
	containerOf(masked_.field).setValue('zip', '12345');
	await expect
		.poll(() => masked_.host.querySelector<HTMLInputElement>('se-masked-input input')!.value)
		.toBe('123-45');
	document.body.replaceChildren();

	const code = await mount(otp);
	containerOf(code.field).setValue('code', '123456');
	await expect
		.poll(() =>
			Array.from(code.host.querySelectorAll<HTMLInputElement>('se-input-otp input'))
				.map((slot) => slot.value)
				.join(''),
		)
		.toBe('123456');
});

test('the default masked value is submitted masked', async () => {
	const { host } = await mount(masked);
	await expect.poll(() => host.querySelector('se-masked-input input')).toBeTruthy();
	await userEvent.type(host.querySelector<HTMLInputElement>('se-masked-input input')!, '12345');

	await expect.poll(() => new FormData(host.querySelector('form')!).get('zip')).toBe('123-45');
});

test('a drop zone stores its files and a reset clears them and the file input', async () => {
	const { host, field } = await mount({ $type: 'drop-zone', id: 'upload', name: 'upload', label: 'Upload' });
	const input = host.querySelector<HTMLInputElement>('se-drop-zone input[type="file"]')!;
	const transfer = new DataTransfer();
	transfer.items.add(new File(['hello'], 'hello.txt', { type: 'text/plain' }));

	input.files = transfer.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));

	await expect
		.poll(() => (containerOf(field).getValue('upload') as File[]).map((file) => file.name))
		.toEqual(['hello.txt']);

	containerOf(field).reset();

	await expect.poll(() => input.files?.length).toBe(0);
	expect(containerOf(field).getValue('upload') ?? []).toEqual([]);
});

test('a field keeps observing only the name attribute of its control and leaves every custom control host free of ARIA', async () => {
	const observed: Array<{ observer: MutationObserver; target: Node; options?: MutationObserverInit }> = [];
	const disconnected = new Set<MutationObserver>();
	const NativeObserver = window.MutationObserver;
	window.MutationObserver = class extends NativeObserver {
		override observe(target: Node, options?: MutationObserverInit) {
			observed.push({ observer: this, target, options });
			disconnected.delete(this);
			super.observe(target, options);
		}
		override disconnect() {
			disconnected.add(this);
			super.disconnect();
		}
	};
	try {
		const { host } = await mount(otp);
		const group = () => host.querySelector('se-input-otp [data-ref="group"]');
		await expect.poll(() => group()?.getAttribute('aria-labelledby')).toBeTruthy();
		await userEvent.type(host.querySelector<HTMLInputElement>('se-input-otp input')!, '1');

		const inField = observed.filter(
			({ observer, target }) =>
				!disconnected.has(observer) && target instanceof Element && target.closest('se-field'),
		);
		expect(inField.length).toBeGreaterThan(0);
		for (const { target, options } of inField) {
			expect(target).toBe(host.querySelector('se-input-otp'));
			expect(options).toEqual({ attributes: true, attributeFilter: ['name'] });
		}
		const otpHost = host.querySelector('se-input-otp')!;
		expect(otpHost.hasAttribute('id')).toBe(false);
		expect(otpHost.hasAttribute('aria-labelledby')).toBe(false);
		expect(host.querySelector('se-input-otp input')?.id).toBe(
			host.querySelector('se-field label')?.getAttribute('for'),
		);
		expect(group()?.hasAttribute('id')).toBe(false);
	} finally {
		window.MutationObserver = NativeObserver;
	}
});

/** Counts the `input` and `change` events a host dispatches on itself. */
function watchEvents(host: Element) {
	const seen: string[] = [];
	for (const type of ['input', 'change', 'rui-change']) {
		host.addEventListener(type, (event) => {
			if (event.target === host) seen.push(type);
		});
	}
	return seen;
}

test('a masked input fires input per typed character, change once on commit and nothing for a programmatic write', async () => {
	const { host, field } = await mount(masked);
	await expect.poll(() => host.querySelector('se-masked-input input')).toBeTruthy();
	const control = host.querySelector('se-masked-input')!;
	const seen = watchEvents(control);

	containerOf(field).setValue('zip', '99999');
	await expect.poll(() => host.querySelector<HTMLInputElement>('se-masked-input input')!.value).toBe('999-99');
	expect(seen).toEqual([]);

	const input = host.querySelector<HTMLInputElement>('se-masked-input input')!;
	await userEvent.clear(input);
	seen.length = 0;
	await userEvent.type(input, '123');
	await userEvent.tab();

	expect(seen.filter((type) => type === 'input')).toHaveLength(3);
	expect(seen.filter((type) => type === 'change')).toHaveLength(1);
	expect(seen).not.toContain('rui-change');
});

test('a drop zone fires input and change once for a pick and nothing for a reset', async () => {
	const { host, field } = await mount({ $type: 'drop-zone', id: 'upload', name: 'upload', label: 'Upload' });
	const seen = watchEvents(host.querySelector('se-drop-zone')!);
	const input = host.querySelector<HTMLInputElement>('se-drop-zone input[type="file"]')!;
	const transfer = new DataTransfer();
	transfer.items.add(new File(['hello'], 'hello.txt', { type: 'text/plain' }));

	input.files = transfer.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
	await expect.poll(() => seen).toEqual(['input', 'change']);

	containerOf(field).reset();
	await expect.poll(() => input.files?.length).toBe(0);
	expect(seen).toEqual(['input', 'change']);
});

test('a typed number off its step grid gets the step rule issue, first among the field issues', async () => {
	const { host, field } = await mount({ $type: 'number', id: 'qty', name: 'qty', min: 0, step: 1 });
	const input = host.querySelector<HTMLInputElement>('se-field input[type="number"]')!;

	await userEvent.type(input, '2.5');
	await userEvent.tab();

	await expect(containerOf(field).validate()).resolves.toEqual({ outcome: 'invalid' });
	expect(selectFieldState(containerOf(field).getSnapshot(), 'qty').error).toMatchObject({
		type: 'step',
		source: 'validation',
		params: { step: 1, base: 0 },
	});
});

test('a number with a default and no min takes its step base from the default, so the untouched field submits', async () => {
	const { host } = await mount({ $type: 'number', id: 'rate', name: 'rate', defaultValue: 1.5, step: 1 });
	const input = host.querySelector<HTMLInputElement>('se-field input[type="number"]')!;
	await expect.poll(() => input.value).toBe('1.5');
	expect(input.getAttribute('value')).toBe('1.5');
	expect(input.validity.stepMismatch).toBe(false);
});
