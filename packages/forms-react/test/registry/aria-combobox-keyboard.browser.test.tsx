import './aria-combobox-keyboard.css';
import { render, screen } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, test, vi } from 'vitest';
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
} from '../../../../registry/aria/primitives/combobox';

const items = [
	{ id: '1', label: 'One star' },
	{ id: '2', label: 'Two stars' },
];

type Item = (typeof items)[number];

function renderCombobox(selectionMode: 'single' | 'multiple', onChange = vi.fn()) {
	render(
		<Combobox aria-label="Stars" selectionMode={selectionMode} onChange={onChange}>
			{selectionMode === 'single' ? (
				<ComboboxInput />
			) : (
				<ComboboxChips>
					<ComboboxChipList<Item>>
						{(item) => <ComboboxChip id={item.id}>{item.label}</ComboboxChip>}
					</ComboboxChipList>
					<ComboboxChipsInput />
				</ComboboxChips>
			)}
			<ComboboxContent>
				<ComboboxList items={items}>
					{(item: Item) => <ComboboxItem id={item.id}>{item.label}</ComboboxItem>}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>,
	);
	return onChange;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/**
 * The combobox spans a phone-wide page with nothing around it, the layout where a popup held to its width has no room.
 *
 * @remarks
 * The stylesheet is what makes the test real: without the generated classes the popup takes no width from them.
 */
beforeEach(() => page.viewport(390, 700));

describe('the React Aria combobox from the keyboard', () => {
	test.each([
		['single', '2'],
		['multiple', ['2']],
	] as const)('%s, ArrowDown opens a list that stays open and takes a pick', async (mode, picked) => {
		const onChange = renderCombobox(mode);
		const input = screen.getByRole('combobox');
		input.focus();

		await userEvent.keyboard('{ArrowDown}');
		await screen.findByRole('listbox');
		await nextFrame();
		await nextFrame();

		const root = document.documentElement;
		expect(root.scrollWidth).toBe(root.clientWidth);
		expect(input).toHaveAttribute('aria-expanded', 'true');

		await userEvent.keyboard('{ArrowDown}{Enter}');

		expect(onChange).toHaveBeenLastCalledWith(picked);
	});
});
