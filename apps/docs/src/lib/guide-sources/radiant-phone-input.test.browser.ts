import { createFormEngine } from '@schema-engine/forms';
import { createRoot } from '@ecopages/jsx/client';
import { RUI_CONTROL_CONNECT_EVENT } from '@ecopages/radiant-ui/form';
import { createFormStateContainer } from '@schema-engine/forms/state-container';
import {
	PhoneInputFieldSchema,
	phoneInputFieldExample,
	type PhoneInputFieldConfig,
} from '@schema-engine/forms/default-elements';
import { FormController, FormRenderer, schemaFormRegistrations } from '@schema-engine/forms-radiant';
import { afterEach, describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { PhoneInputElementRegistration, SePhoneInput } from './radiant-phone-input';
import { createPhoneValidationRegistration } from './radiant-phone-number';

afterEach(() => document.body.replaceChildren());

const engine = createFormEngine({ elements: [...schemaFormRegistrations, PhoneInputElementRegistration] });
const phone = { $type: 'phone-input', id: 'contact', name: 'contact', label: 'Contact' } as const;

/** Renders one element in a one-step form that validates on blur, and waits for its field to be ready. */
async function mountField(element: Record<string, unknown>) {
	const host = document.createElement('div');
	document.body.append(host);
	const config = {
		id: 'phones',
		validationMode: 'onBlur',
		steps: [{ id: 'main', title: 'Main', elements: [element] }],
	};
	createRoot(host).render(FormRenderer({ config: engine.validateForm(config), engine }));
	await expect.poll(() => host.querySelector('se-field')).toBeTruthy();
	const field = host.querySelector<HTMLElement>('se-field')!;
	await expect.poll(() => new FormController(field).container).toBeTruthy();
	await expect.poll(() => host.querySelector('se-phone-input[data-ready]')).toBeTruthy();
	return { host, field, container: () => new FormController(field).container! };
}

const watchEvents = (target: Element) => {
	const seen: string[] = [];
	for (const type of ['input', 'change', 'rui-change']) target.addEventListener(type, () => seen.push(type));
	return seen;
};

describe('the copied phone input', () => {
	test('labels its number input and leaves the host free of ARIA', async () => {
		const { host } = await mountField({ ...phone, label: 'Mobile phone' });

		await expect.element(page.getByRole('textbox', { name: /^Mobile phone/ })).toBeInTheDocument();
		const phoneHost = host.querySelector('se-phone-input')!;
		expect(phoneHost.hasAttribute('aria-labelledby')).toBe(false);
		expect(phoneHost.hasAttribute('aria-invalid')).toBe(false);
	});

	test('keeps the same input when its field becomes invalid', async () => {
		const { host } = await mountField({ ...phone, rules: [{ $type: 'required', message: 'Required' }] });
		const selector = 'se-phone-input [data-ref="number"]';
		await expect.poll(() => host.querySelector(selector)?.id).toBeTruthy();
		const input = host.querySelector<HTMLInputElement>(selector)!;
		input.focus();

		await userEvent.tab();

		await expect.poll(() => input.getAttribute('aria-invalid')).toBe('true');
		expect(host.querySelector(selector)).toBe(input);
	});

	test('shows the country as its ISO code, takes its number from "ES" and writes no raw HTML', async () => {
		const { host, container } = await mountField(phone);
		const control = host.querySelector('se-phone-input')!;
		const select = control.querySelector('rui-select')!;

		select.value = ['ES'];
		select.dispatchEvent(new Event('change', { bubbles: true }));
		await expect.poll(() => control.getAttribute('data-country')).toBe('ES');
		await userEvent.type(host.querySelector<HTMLInputElement>('se-phone-input [data-ref="number"]')!, '612345678');

		await expect.poll(() => container().getValue('contact')).toBe('+34612345678');
		expect(host.querySelector('.rui-select__value')?.textContent?.trim()).toBe('ES');
		expect(host.querySelector('.rui-select__value svg, .rui-select__value img')).toBeNull();
	});

	test('options carry their name, ISO code and calling code, which the search matches', async () => {
		const { host } = await mountField(phone);

		await expect
			.poll(
				() =>
					[...host.querySelectorAll('se-phone-input [role="option"]')].find((option) =>
						option.textContent?.includes('United Kingdom'),
					)?.textContent,
			)
			.toMatch(/GB.*United Kingdom.*\+44/);
	});

	test('a programmatic write reaches the visible number', async () => {
		const { host, container } = await mountField(phone);

		container().setValue('contact', '+14155550123');

		const number = host.querySelector<HTMLInputElement>('se-phone-input [data-ref="number"]')!;
		await expect.poll(() => number.value).toBe('(415) 555-0123');
		expect(host.querySelector('se-phone-input')!.getAttribute('data-country')).toBe('US');
	});

	test('a reset clears the visible number', async () => {
		const { host, container } = await mountField(phone);
		const number = host.querySelector<HTMLInputElement>('se-phone-input [data-ref="number"]')!;
		await userEvent.type(number, '4155550123');
		await expect.poll(() => number.value).toBe('(415) 555-0123');
		expect(container().getValue('contact')).toBe('+14155550123');

		container().reset();

		await expect.poll(() => number.value).toBe('');
		expect(container().getValue('contact') ?? '').toBe('');
	});

	test('submits its E.164 number in native form data', async () => {
		const { host } = await mountField(phone);
		await userEvent.type(host.querySelector<HTMLInputElement>('se-phone-input [data-ref="number"]')!, '4155550123');

		await expect.poll(() => new FormData(host.querySelector('form')!).get('contact')).toBe('+14155550123');
	});

	test('fires input per typed digit and change once on commit, and nothing for a programmatic write', async () => {
		const { host, container } = await mountField(phone);
		const seen = watchEvents(host.querySelector('se-phone-input')!);
		const number = host.querySelector<HTMLInputElement>('se-phone-input [data-ref="number"]')!;

		container().setValue('contact', '+14155550123');
		await expect.poll(() => number.value).toBe('(415) 555-0123');
		expect(seen).toEqual([]);

		await userEvent.clear(number);
		seen.length = 0;
		await userEvent.type(number, '4155550');
		await userEvent.tab();

		expect(seen.filter((type) => type === 'input').length).toBeGreaterThan(0);
		expect(seen.filter((type) => type === 'change')).toHaveLength(1);
		expect(seen).not.toContain('rui-change');
	});

	test('takes its country from the select and fires input and change', async () => {
		const { host, container } = await mountField({ ...phone, defaultValue: '+14155550123' });
		const control = host.querySelector('se-phone-input')!;
		const seen = watchEvents(control);
		const select = control.querySelector('rui-select')!;

		select.value = ['GB'];
		select.dispatchEvent(new Event('change', { bubbles: true }));

		await expect.poll(() => control.getAttribute('data-country')).toBe('GB');
		expect(seen).toEqual(['input', 'change']);
		expect(String(container().getValue('contact'))).toMatch(/^\+44/);
	});

	test('announces itself when it connects, so a field that registered before it can seed its value', async () => {
		void SePhoneInput;
		await customElements.whenDefined('se-phone-input');
		const field = document.createElement('div');
		const heard: Element[] = [];
		field.addEventListener(RUI_CONTROL_CONNECT_EVENT, (event) => heard.push(event.target as Element));
		document.body.append(field);

		const host = document.createElement('se-phone-input');
		field.append(host);

		await expect.poll(() => heard).toContain(host);
	});
});

describe('the phone-input contract', () => {
	test('validates a complete configuration and the documented example', () => {
		const config: PhoneInputFieldConfig = {
			$type: 'phone-input',
			id: 'phone',
			name: 'phone',
			label: 'Phone',
			defaultCountry: 'US',
			international: true,
			placeholder: 'Enter phone number',
		};

		expect(PhoneInputFieldSchema.safeParse(config).success).toBe(true);
		expect(PhoneInputFieldSchema.safeParse(phoneInputFieldExample).success).toBe(true);
	});

	test('rejects another element type and keeps authored rules unchanged', () => {
		expect(PhoneInputFieldSchema.safeParse({ $type: 'input', id: 'phone', name: 'phone' }).success).toBe(false);
		expect(
			PhoneInputFieldSchema.parse({
				$type: 'phone-input',
				id: 'phone',
				name: 'phone',
				rules: [{ $type: 'phone', message: 'Use a complete number' }],
			}).rules,
		).toEqual([{ $type: 'phone', message: 'Use a complete number' }]);
	});
});

describe('which phone check runs', () => {
	async function check(withCopy: boolean): Promise<string> {
		const checking = createFormEngine({
			elements: schemaFormRegistrations,
			validations: withCopy ? [createPhoneValidationRegistration()] : [],
		});
		const config = checking.defineForm({
			id: 'phone',
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [{ $type: 'input', id: 'phone', name: 'phone', rules: [{ $type: 'phone' }] }],
				},
			],
		});
		const container = createFormStateContainer({
			config,
			registry: checking.validations,
			defaults: { phone: '+9991234567' },
		});
		return (await container.validate()).outcome;
	}

	test('an engine with schemaFormRegistrations only checks E.164 syntax, so the number passes', async () => {
		expect(await check(false)).toBe('passed');
	});

	test('an engine with the copied validation rejects a number that is not assigned', async () => {
		expect(await check(true)).toBe('invalid');
	});
});
