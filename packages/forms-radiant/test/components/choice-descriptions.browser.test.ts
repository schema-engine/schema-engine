import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { mountField } from './mount-field';

afterEach(() => document.body.replaceChildren());

const options = [
	{ value: 'email', label: 'Email', description: 'One message a week' },
	{ value: 'sms', label: 'SMS' },
];

/** The text of the elements an `aria-describedby` names, which is how an option is described. */
function describedText(control: Element): string[] {
	return (control.getAttribute('aria-describedby') ?? '')
		.split(/\s+/)
		.filter(Boolean)
		.map((id) => document.getElementById(id)?.textContent?.trim() ?? '');
}

test.each([
	['radio', 'radio'],
	['checkbox-group', 'checkbox'],
] as const)('a %s option with a description is described by it, and named by its label alone', async ($type, role) => {
	await mountField({ $type, id: 'contact', name: 'contact', label: 'Contact', options });

	const described = page.getByRole(role, { name: 'Email', exact: true });
	await expect.element(described).toBeInTheDocument();
	expect(describedText(described.element())).toEqual(['One message a week']);

	const plain = page.getByRole(role, { name: 'SMS', exact: true });
	await expect.element(plain).toBeInTheDocument();
	expect(plain.element().hasAttribute('aria-describedby')).toBe(false);
	expect(document.querySelectorAll('[data-option-description]')).toHaveLength(1);
});

test.each(['select', 'combobox'] as const)(
	'a %s option with a description is described by it, and the control shows the label alone',
	async ($type) => {
		const { host } = await mountField({
			$type,
			id: 'contact',
			name: 'contact',
			label: 'Contact',
			options,
			defaultValue: 'email',
		});

		const shown = host.querySelector<HTMLElement>('[data-select-trigger], [data-combobox-input]')!;
		await expect
			.poll(() => (shown instanceof HTMLInputElement ? shown.value : (shown.textContent ?? '')).trim())
			.toBe('Email');

		await userEvent.click(host.querySelector<HTMLElement>('[data-select-trigger], [data-combobox-trigger]')!);
		const described = page.getByRole('option', { name: 'Email', exact: true });
		await expect.element(described).toBeInTheDocument();
		expect(describedText(described.element())).toEqual(['One message a week']);

		const plain = document.querySelector('[role="option"][data-value="sms"]');
		expect(plain?.textContent).toBe('SMS');
		expect(plain?.hasAttribute('aria-describedby')).toBe(false);
		expect(document.querySelectorAll('[data-option-description]')).toHaveLength(1);
	},
);
