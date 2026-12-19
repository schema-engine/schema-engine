import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

/**
 * The shared select as a Radix install gets it: shadcn's Radix `select` and the port's own multiple select primitive.
 */
vi.mock('@/components/ui/select', () => import('../../../../registry/radix/ui-stubs/select'));
vi.mock(
	'@/components/ui/schema-engine/components/multiple-select',
	async () => await import('../../../../registry/radix/primitives/multiple-select'),
);

const engine = createFormEngine({ elements: [SelectElementRegistration, SubmitButtonElementRegistration] });

const options = [
	{ value: 1, label: 'Alpha' },
	{ value: 2, label: 'Beta' },
	{ value: 3, label: 'Gamma' },
];

function renderSelect(defaultValues: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
	const onSubmit = vi.fn();
	const config = engine.validateForm({
		id: 'many',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'select', id: 'pick', name: 'pick', label: 'Pick', options, multiple: true, ...extra },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});
	render(<FormRenderer engine={engine} config={config} defaultValues={defaultValues} onSubmit={onSubmit} />);
	return onSubmit;
}

const option = (name: string) => screen.getByRole('option', { name });

async function send(onSubmit: ReturnType<typeof vi.fn>) {
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
	await userEvent.click(screen.getByRole('button', { name: 'Send' }));
	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	return onSubmit.mock.calls[0]?.[0];
}

describe('the Radix multiple select', () => {
	test('a keyboard user opens the list into its options, chooses two and deselects one', async () => {
		const onSubmit = renderSelect();

		await userEvent.tab();
		await userEvent.keyboard('{Enter}');
		await screen.findByRole('listbox');
		await expect.poll(() => document.activeElement).toBe(option('Alpha'));
		await userEvent.keyboard('{Enter}');
		await userEvent.keyboard('{ArrowDown}');
		await expect.poll(() => document.activeElement).toBe(option('Beta'));
		await userEvent.keyboard('{Enter}');
		await userEvent.keyboard('{ArrowUp}');
		await expect.poll(() => document.activeElement).toBe(option('Alpha'));
		await userEvent.keyboard(' ');

		await expect.poll(() => option('Alpha').getAttribute('aria-selected')).toBe('false');
		expect(await send(onSubmit)).toEqual({ pick: [2] });
	});

	test('a click opens the list, keeps it open over picks and leaves focus on the picked option', async () => {
		const onSubmit = renderSelect();

		await userEvent.click(screen.getByRole('combobox'));
		await userEvent.click(await screen.findByRole('option', { name: 'Gamma' }));
		await userEvent.click(option('Alpha'));

		expect(option('Alpha')).toHaveFocus();
		expect(await send(onSubmit)).toEqual({ pick: [3, 1] });
	});

	test('says which options of its list are chosen, and names the list by the field', async () => {
		renderSelect({ pick: [2] });

		await userEvent.tab();
		await userEvent.keyboard('{Enter}');

		const list = await screen.findByRole('listbox', { name: 'Pick' });
		expect(list).toHaveAttribute('aria-multiselectable', 'true');
		expect(screen.getAllByRole('option').map((item) => item.getAttribute('aria-selected'))).toEqual([
			'false',
			'true',
			'false',
		]);
		await userEvent.keyboard('{Home}');
		await expect.poll(() => document.activeElement).toBe(option('Alpha'));
		expect(option('Beta')).toHaveAttribute('aria-selected', 'true');
		expect(option('Alpha')).toHaveAttribute('aria-selected', 'false');
	});

	test('typing on the closed trigger chooses nothing', async () => {
		const onSubmit = renderSelect();

		await userEvent.tab();
		await userEvent.keyboard('g');

		expect(screen.queryByRole('listbox')).toBeNull();
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]?.pick ?? []).toEqual([]);
	});

	test('a single select still opens on its chosen option', async () => {
		renderSelect({ pick: 2 }, { multiple: false });

		await userEvent.tab();
		await userEvent.keyboard('{Enter}');

		await expect.poll(() => document.activeElement).toBe(await screen.findByRole('option', { name: 'Beta' }));
	});
});
