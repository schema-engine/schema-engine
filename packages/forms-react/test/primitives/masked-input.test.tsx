import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { describeMaskedInputBehaviour } from '../../../../test-utils/masked-input-acceptance';
import { MaskedInput } from '@/components/ui/schema-engine/components/masked-input';

function MaskedInputHarness({ mask = '0000', unmask = false }: { mask?: string; unmask?: boolean }) {
	const [value, setValue] = useState('');

	return (
		<>
			<MaskedInput
				mask={mask}
				unmask={unmask}
				onChange={setValue}
				data-testid="masked-input"
				aria-label="Masked value"
			/>
			<span data-testid="value">{value}</span>
		</>
	);
}

describe('MaskedInput primitive', () => {
	test('formats and reports edits on an input without selection APIs', async () => {
		const accept = vi.fn();
		render(<MaskedInput mask="00" type="number" onAccept={accept} aria-label="Code" />);
		const input = screen.getByRole('spinbutton', { name: 'Code' });

		await userEvent.fill(input, '123');

		expect(input).toHaveValue(12);
		expect(accept).toHaveBeenLastCalledWith('12');
	});

	test('reports the display when the mask changes', () => {
		const change = vi.fn();
		const { rerender } = render(<MaskedInput mask="00-00" defaultMaskValue="12-34" onChange={change} />);

		expect(change).not.toHaveBeenCalled();
		rerender(<MaskedInput mask="0000" defaultMaskValue="12-34" onChange={change} />);

		expect(screen.getByRole('textbox')).toHaveValue('1234');
		expect(change.mock.calls).toEqual([['1234']]);
	});

	test('reports the unmasked value when its slot definition changes', () => {
		const change = vi.fn();
		const { rerender } = render(
			<MaskedInput mask="XX" definitions={{ X: /[AB]/ }} unmask defaultMaskValue="AB" onChange={change} />,
		);

		expect(change).not.toHaveBeenCalled();
		rerender(<MaskedInput mask="XX" definitions={{ X: /B/ }} unmask defaultMaskValue="AB" onChange={change} />);

		expect(screen.getByRole('textbox')).toHaveValue('B');
		expect(change.mock.calls).toEqual([['B']]);
	});

	test('preserves provisional text on rerender with equivalent inline definitions', () => {
		const change = vi.fn();
		const { rerender } = render(<MaskedInput mask="XX-X" definitions={{ X: /[a-z]/ }} onChange={change} />);
		const input = screen.getByRole<HTMLInputElement>('textbox');
		input.focus();
		input.value = 'ni';
		input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));

		rerender(<MaskedInput mask="XX-X" definitions={{ X: /[a-z]/ }} onChange={change} />);

		expect(input).toHaveValue('ni');
		expect(change).not.toHaveBeenCalled();
	});

	test('renders with schema-engine slot marker', () => {
		render(<MaskedInputHarness />);
		expect(screen.getByTestId('masked-input')).toHaveAttribute('data-slot', 'masked-input');
	});

	test('applies initial mask value from defaultMaskValue', async () => {
		render(<MaskedInput mask="00-00" defaultMaskValue="12-34" data-testid="masked-input" />);

		await waitFor(() => {
			expect(screen.getByTestId('masked-input')).toHaveValue('12-34');
		});
	});

	test('applies mask formatting and reports masked values by default', async () => {
		render(<MaskedInputHarness mask="00-00" />);
		const input = screen.getByTestId('masked-input');

		await userEvent.type(input, '1234');

		await waitFor(() => {
			expect(screen.getByTestId('value').textContent).toBe('12-34');
		});
	});

	test('reports unmasked values when unmask is enabled', async () => {
		render(<MaskedInputHarness mask="00-00" unmask={true} />);
		const input = screen.getByTestId('masked-input');

		await userEvent.type(input, '1234');

		await waitFor(() => {
			expect(screen.getByTestId('value').textContent).toBe('1234');
		});
	});

	test('leaves the text alone while an IME composes and formats it when the composition ends', async () => {
		render(<MaskedInputHarness mask="aa-00" />);
		const input = screen.getByTestId<HTMLInputElement>('masked-input');
		input.focus();

		input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
		input.value = 'ab';
		input.setSelectionRange(2, 2);
		input.dispatchEvent(
			new InputEvent('input', {
				bubbles: true,
				isComposing: true,
				inputType: 'insertCompositionText',
				data: 'ab',
			}),
		);

		expect(input.value).toBe('ab');
		expect(input.selectionStart).toBe(2);
		expect(screen.getByTestId('value').textContent).toBe('');

		input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'ab' }));

		expect(input.value).toBe('ab-');
		expect(input.selectionStart).toBe(3);
		await waitFor(() => {
			expect(screen.getByTestId('value').textContent).toBe('ab-');
		});
	});
});

describeMaskedInputBehaviour('Forms React', async ({ mask, definitions, unmask, defaultValue }) => {
	let value = defaultValue ?? '';
	const reported: string[] = [];
	render(
		<MaskedInput
			mask={mask}
			definitions={definitions}
			defaultMaskValue={defaultValue}
			unmask={unmask}
			onChange={(next) => {
				value = next;
				reported.push(next);
			}}
			aria-label="Masked value"
		/>,
	);
	return {
		input: screen.getByLabelText<HTMLInputElement>('Masked value'),
		value: () => value,
		reports: () => reported,
	};
});
