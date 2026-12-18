import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { FormRenderer } from '@/components/internals/form-renderer';

/**
 * The Radix port ships the shared combobox with its own primitive, over the app's shadcn `command`, which wraps cmdk.
 *
 * @remarks The config alias resolves the primitive to the Base UI port, whose export names the Radix one shares, and `@/components/ui/command` to a stub that does not filter, so a browser-mode `vi.mock` stands in for both.
 */
vi.mock(
	'@/components/ui/schema-engine/components/combobox',
	async () => await import('../../../../registry/radix/primitives/combobox'),
);
vi.mock('@/components/ui/command', async () => {
	const { Command } = await import('cmdk');
	return {
		Command,
		CommandInput: Command.Input,
		CommandList: Command.List,
		CommandEmpty: Command.Empty,
		CommandGroup: Command.Group,
		CommandItem: Command.Item,
	};
});

const engine = createFormEngine({ elements: schemaFormRegistrations });

const stars = [
	{ value: 1, label: 'One star' },
	{ value: 2, label: 'Two stars' },
];

function renderCombobox(onSubmit = vi.fn(), extra: Record<string, unknown> = {}, defaultValues = {}) {
	const config = engine.validateForm({
		id: 'values',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'combobox', id: 'flavour', name: 'flavour', label: 'Flavour', options: stars, ...extra },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});
	render(<FormRenderer engine={engine} config={config} defaultValues={defaultValues} onSubmit={onSubmit} />);
	return onSubmit;
}

describe('the Radix combobox', () => {
	test('names the button of the multiple combobox by what it does', () => {
		renderCombobox(vi.fn(), { multiple: true });

		expect(screen.getByRole('combobox', { name: 'Show options' })).toBeVisible();
	});

	test('a chip removes its own option, whose value differs from its label', async () => {
		const onSubmit = renderCombobox(vi.fn(), { multiple: true }, { flavour: [1, 2] });

		await userEvent.click(screen.getAllByRole('button', { name: 'Remove' })[1]!);
		await userEvent.keyboard('{Escape}');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ flavour: [1] });
	});

	test('the chips of a disabled combobox remove nothing', async () => {
		renderCombobox(vi.fn(), { multiple: true, disabled: true }, { flavour: [1] });

		expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
	});

	test('filters the options by the label typed in its search', async () => {
		renderCombobox();

		await userEvent.click(screen.getByRole('combobox'));
		await userEvent.fill(screen.getByPlaceholderText('Search...'), 'Two');

		await expect.element(screen.getByRole('option', { name: 'Two stars' })).toBeVisible();
		expect(screen.queryByRole('option', { name: 'One star' })).toBeNull();
	});

	test('lists each option by its label and submits its declared value', async () => {
		const onSubmit = renderCombobox();

		await userEvent.click(screen.getByRole('combobox'));
		await userEvent.click(screen.getByRole('option', { name: 'Two stars' }));
		expect(screen.getByRole('combobox')).toHaveTextContent('Two stars');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ flavour: 2 });
	});

	test('names each option by its label and describes it by its description', async () => {
		renderCombobox(vi.fn(), { options: [{ ...stars[0], description: 'The least' }, stars[1]] });

		await userEvent.click(screen.getByRole('combobox'));

		expect(await screen.findByRole('option', { name: 'One star', description: 'The least' })).toBeVisible();
		expect(screen.getByRole('option', { name: 'Two stars' })).not.toHaveAccessibleDescription();
	});

	test('read-only, it stays closed and focusable, says so and submits the value it holds', async () => {
		const onSubmit = renderCombobox(vi.fn(), { readOnly: true }, { flavour: 1 });
		const trigger = screen.getByRole('combobox');

		expect(trigger).toHaveAttribute('aria-readonly', 'true');
		await userEvent.click(trigger);
		await userEvent.keyboard('{Enter}');
		expect(trigger).toHaveFocus();
		expect(trigger).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByRole('option', { name: 'Two stars' })).toBeNull();
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ flavour: 1 });
	});
});
