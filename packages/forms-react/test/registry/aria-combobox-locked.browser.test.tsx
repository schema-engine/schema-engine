import { render, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import {
	Combobox,
	ComboboxChip,
	ComboboxChipList,
	ComboboxChips,
	ComboboxChipsInput,
	ComboboxContent,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
	ComboboxTrigger,
} from '../../../../registry/aria/primitives/combobox';
import { keepClosedPopupsMounted } from '../helpers/keep-closed-popups-mounted';

const items = [
	{ id: '1', label: 'One star' },
	{ id: '2', label: 'Two stars' },
];

type Item = (typeof items)[number];

function renderCombobox(state: { isDisabled?: boolean; isReadOnly?: boolean }, onChange = vi.fn()) {
	render(
		<Combobox {...state} aria-label="Stars" selectionMode="multiple" value={['2']} onChange={onChange}>
			<ComboboxChips>
				<ComboboxChipList<Item>>
					{(item) => <ComboboxChip id={item.id}>{item.label}</ComboboxChip>}
				</ComboboxChipList>
				<ComboboxChipsInput />
			</ComboboxChips>
			<ComboboxContent>
				<ComboboxList items={items}>
					{(item: Item) => <ComboboxItem id={item.id}>{item.label}</ComboboxItem>}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>,
	);
	return onChange;
}

const chip = () => screen.getByRole('row', { name: /Two stars/ });
const remove = () => within(chip()).getByRole('button');

describe('the React Aria combobox that takes no change', () => {
	test('disabled, its chip removes nothing and says so', () => {
		const onChange = renderCombobox({ isDisabled: true });

		expect(remove()).toBeDisabled();
		remove().click();

		expect(onChange).not.toHaveBeenCalled();
		expect(chip()).toBeInTheDocument();
	});

	test.each([
		['disabled', { isDisabled: true }],
		['read-only', { isReadOnly: true }],
	])('%s, neither a press on its chips nor the arrow keys open the list', async (_, state) => {
		const onChange = renderCombobox(state);

		await userEvent.click(screen.getByText('Two stars'), { force: true });
		screen.getByRole('combobox').focus();
		await userEvent.keyboard('{ArrowDown}{Enter}');

		expect(screen.queryByRole('listbox')).toBeNull();
		expect(onChange).not.toHaveBeenCalled();
	});

	test('read-only, its chip removes nothing and its button says so', async () => {
		const onChange = renderCombobox({ isReadOnly: true });

		expect(remove()).toBeDisabled();
		await userEvent.click(remove(), { force: true });

		expect(onChange).not.toHaveBeenCalled();
		expect(chip()).toBeInTheDocument();
	});

	test('read-only, Delete on a chip and Backspace in the input remove nothing', async () => {
		const onChange = renderCombobox({ isReadOnly: true });

		chip().focus();
		await userEvent.keyboard('{Delete}');
		screen.getByRole('combobox').focus();
		await userEvent.keyboard('{Backspace}');

		expect(onChange).not.toHaveBeenCalled();
		expect(chip()).toBeInTheDocument();
	});
});

describe("the React Aria combobox's open button", () => {
	test('takes the disabled prop of a button, and stays disabled in a disabled combobox', () => {
		render(
			<>
				<Combobox aria-label="Open one">
					<ComboboxTrigger disabled />
				</Combobox>
				<Combobox aria-label="Open two" isDisabled>
					<ComboboxTrigger disabled={false} />
				</Combobox>
			</>,
		);

		for (const button of screen.getAllByRole('button', { hidden: true })) expect(button).toBeDisabled();
		expect(screen.getAllByRole('button', { hidden: true })).toHaveLength(2);
	});
});

describe.each([
	['read-only', { isReadOnly: true }],
	['disabled', { isDisabled: true }],
])('a React Aria combobox locked %s while open', (_, state) => {
	test('closes its list and selects nothing as the list leaves the screen', async () => {
		keepClosedPopupsMounted();
		const onChange = vi.fn();
		const tree = (locked: object) => (
			<Combobox {...locked} aria-label="Stars" onChange={onChange}>
				<ComboboxInput />
				<ComboboxContent>
					<ComboboxList items={items}>
						{(item: Item) => <ComboboxItem id={item.id}>{item.label}</ComboboxItem>}
					</ComboboxList>
				</ComboboxContent>
			</Combobox>
		);
		const view = render(tree({}));
		screen.getByRole('combobox').focus();
		await userEvent.keyboard('{ArrowDown}');
		await screen.findByRole('option', { name: 'One star' });

		view.rerender(tree(state));
		await userEvent.keyboard('{Enter}');
		screen.queryByRole('option', { name: 'Two stars', hidden: true })?.click();

		await expect
			.poll(() => screen.getByRole('combobox', { hidden: true }).getAttribute('aria-expanded'))
			.toBe('false');
		expect(onChange).not.toHaveBeenCalled();
	});
});
