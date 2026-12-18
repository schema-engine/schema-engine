import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { containerOf, mountField } from './mount-field';

afterEach(() => document.body.replaceChildren());

const options = [
	{ value: 'news', label: 'News' },
	{ value: 'sales', label: 'Sales' },
	{ value: 'support', label: 'Support' },
];

test.each(['select', 'combobox'] as const)(
	'a multiple %s paints a chip for each chosen option and removes it on its remove control, without the tag group element',
	async ($type) => {
		const { host, field } = await mountField({
			$type,
			id: 'topics',
			name: 'topics',
			label: 'Topics',
			multiple: true,
			options,
			defaultValue: ['news', 'support'],
		});

		const chips = () =>
			[...host.querySelectorAll('[data-tag-group] [data-tag]')].map((chip) => chip.getAttribute('data-value'));
		await expect.poll(chips).toEqual(['news', 'support']);
		expect(customElements.get('rui-tag-group')).toBeUndefined();

		await userEvent.click(host.querySelector<HTMLElement>('[data-tag][data-value="news"] [data-tag-remove]')!);

		await expect.poll(chips).toEqual(['support']);
		expect(containerOf(field).getValue('topics')).toEqual(['support']);
	},
);
