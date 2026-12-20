import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import '@/styles/hosts.css';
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
	'a multiple %s paints a chip for each chosen option and removes it on its remove control, keeping focus on the chips, without the tag group element',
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
			[...host.querySelectorAll('[data-tag-group] [data-rui-managed-list] [data-tag]')].map((chip) =>
				chip.getAttribute('data-value'),
			);
		await expect.poll(chips).toEqual(['news', 'support']);
		expect([...host.querySelectorAll('[data-tag]')].filter((chip) => chip.checkVisibility())).toHaveLength(2);
		expect(customElements.get('rui-tag-group')).toBeUndefined();

		const remove = (value: string) =>
			host.querySelector<HTMLElement>(`[data-rui-managed-list] [data-value="${value}"] [data-tag-remove]`);
		await userEvent.click(remove('news')!);

		await expect.poll(chips).toEqual(['support']);
		await expect
			.poll(() => document.activeElement?.closest('[data-tag]')?.getAttribute('data-value'))
			.toBe('support');
		expect(containerOf(field).getValue('topics')).toEqual(['support']);
	},
);
