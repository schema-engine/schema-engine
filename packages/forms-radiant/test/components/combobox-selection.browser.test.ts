import { afterEach, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { containerOf, mountField } from './mount-field';

afterEach(() => document.body.replaceChildren());

const options = [
	{ value: 'news', label: 'News' },
	{ value: 'sales', label: 'Sales' },
	{ value: 'support', label: 'Support' },
];

async function mountCombobox() {
	const { host, field } = await mountField({
		$type: 'combobox',
		id: 'team',
		name: 'team',
		label: 'Team',
		options,
		defaultValue: 'sales',
	});
	const input = host.querySelector<HTMLInputElement>('[data-combobox-input]')!;
	const shown = () =>
		[...host.querySelectorAll<HTMLElement>('[role="option"]')]
			.filter((option) => option.checkVisibility())
			.map((option) => option.getAttribute('data-value'));
	await expect.poll(() => input.value).toBe('Sales');
	return { field, input, shown };
}

test('a combobox with a value opens with every option, and filters once its text is edited', async () => {
	const { input, shown } = await mountCombobox();
	expect(input.hasAttribute('data-rui-selection-text')).toBe(true);

	await userEvent.click(page.getByRole('button', { name: /open|show|toggle/i }));

	await expect.poll(shown).toEqual(['news', 'sales', 'support']);

	await userEvent.fill(input, 'sup');

	await expect.poll(shown).toEqual(['support']);
	expect(input.hasAttribute('data-rui-selection-text')).toBe(false);
});

test('a combobox shows every option again after a pick', async () => {
	const { field, input, shown } = await mountCombobox();

	await userEvent.fill(input, 'sup');
	await userEvent.click(page.getByRole('option', { name: 'Support' }));

	await expect.poll(() => input.value).toBe('Support');
	expect(input.hasAttribute('data-rui-selection-text')).toBe(true);
	expect(containerOf(field).getValue('team')).toBe('support');

	await userEvent.click(page.getByRole('button', { name: /open|show|toggle/i }));

	await expect.poll(shown).toEqual(['news', 'sales', 'support']);
});
