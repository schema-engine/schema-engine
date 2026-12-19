import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine, defineInput } from '@schema-engine/forms';
import { ComboboxElementContract } from '@schema-engine/forms/default-elements';
import { ComboboxElementRegistration } from '@/components/schema-engine/forms/inputs/form-combobox.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { FormCombobox } from '@/components/schema-engine/forms/inputs/form-combobox';
import type { ComboboxFieldProps } from '@/components/schema-engine/forms/inputs/form-combobox.types';
import { FormRenderer } from '@/components/internals/form-renderer';
import {
	Combobox,
	ComboboxContent,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
} from '../../../../registry/base-ui/primitives/combobox';
import { keepClosedPopupsMounted } from '../helpers/keep-closed-popups-mounted';
import { type Lock, lockable, LockProvider } from '../helpers/lockable';

const engine = createFormEngine({ elements: [ComboboxElementRegistration, SubmitButtonElementRegistration] });

const options = [
	{ value: 'a', label: 'Alpha' },
	{ value: 'b', label: 'Beta' },
];

function renderCombobox(state: Record<string, unknown>, value: unknown = ['a']) {
	const onSubmit = vi.fn();
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'locked',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{
								$type: 'combobox',
								id: 'pick',
								name: 'pick',
								label: 'Pick',
								options,
								multiple: true,
								...state,
							},
							{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
						],
					},
				],
			})}
			defaultValues={{ pick: value }}
			onSubmit={onSubmit}
		/>,
	);
	return onSubmit;
}

describe('the Base UI combobox that takes no change', () => {
	test.each([
		['disabled', { disabled: true }],
		['read-only', { readOnly: true }],
	])('%s, neither a press on its chips, its button nor the arrow keys open the list', async (_, state) => {
		renderCombobox(state);

		await userEvent.click(screen.getByText('Alpha'), { force: true });
		await userEvent.click(screen.getByRole('button', { name: 'Pick' }), { force: true });
		screen.getAllByRole('combobox')[0]?.focus();
		await userEvent.keyboard('{ArrowDown}{Enter}');

		expect(screen.queryByRole('listbox')).toBeNull();
		expect(screen.queryByRole('option')).toBeNull();
	});

	test('read-only, its chip removes nothing', async () => {
		const onSubmit = renderCombobox({ readOnly: true });

		await userEvent.click(screen.getByRole('button', { name: 'Remove' }), { force: true });
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ pick: ['a'] });
	});

	test.each([
		['disabled', { disabled: true }],
		['read-only', { readOnly: true }],
	])('%s, a single one opens no list from its input, its button or the arrow keys', async (_, state) => {
		renderCombobox({ multiple: false, ...state }, 'a');

		await userEvent.click(screen.getByRole('combobox'), { force: true });
		await userEvent.click(screen.getByRole('button', { name: 'Pick', hidden: true }), { force: true });
		screen.getByRole('combobox').focus();
		await userEvent.keyboard('{ArrowDown}{Enter}');

		expect(screen.queryByRole('listbox')).toBeNull();
	});
});

const fruits = ['apple', 'pear'];

function Fruits(props: {
	readOnly?: boolean;
	disabled?: boolean;
	defaultOpen?: boolean;
	onValueChange?: (next: string | null) => void;
}) {
	return (
		<Combobox items={fruits} {...props}>
			<ComboboxInput aria-label="Fruit" />
			<ComboboxContent>
				<ComboboxList>
					{(item: string) => (
						<ComboboxItem key={item} value={item}>
							{item}
						</ComboboxItem>
					)}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>
	);
}

const input = () => screen.getByRole('combobox', { hidden: true });

describe.each([
	['read-only', { readOnly: true }],
	['disabled', { disabled: true }],
])('a Base UI combobox that is %s is never open', (_, state) => {
	test('it closes its open list when it locks, and stays closed when it unlocks', async () => {
		const view = render(<Fruits />);
		await userEvent.click(input());
		await screen.findByRole('listbox');

		view.rerender(<Fruits {...state} />);

		await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
		expect(input()).toHaveAttribute('aria-expanded', 'false');
		view.rerender(<Fruits />);
		expect(input()).toHaveAttribute('aria-expanded', 'false');
	});

	test('it starts closed despite defaultOpen', () => {
		render(<Fruits {...state} defaultOpen />);

		expect(input()).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByRole('listbox')).toBeNull();
	});

	test('it selects nothing while its list leaves the screen', async () => {
		keepClosedPopupsMounted();
		const onValueChange = vi.fn();
		const view = render(<Fruits onValueChange={onValueChange} />);
		await userEvent.click(input());
		await userEvent.keyboard('{ArrowDown}');

		view.rerender(<Fruits {...state} onValueChange={onValueChange} />);
		await userEvent.keyboard('{Enter}');
		screen.queryByRole('option', { name: 'pear', hidden: true })?.click();

		expect(onValueChange).not.toHaveBeenCalled();
	});
});

const picked = vi.fn();
const LockedCombobox = lockable((props: ComboboxFieldProps) => <FormCombobox {...props} onChange={picked} />);
const spied = createFormEngine({ elements: [defineInput({ ...ComboboxElementContract, render: LockedCombobox })] });

describe.each([
	['single', false],
	['multiple', true],
])('the %s Base UI combobox', (_, multiple) => {
	test.each(['disabled', 'readOnly'])(
		'closes its list and writes nothing when it turns %s while open',
		async (lock) => {
			picked.mockClear();
			const config = spied.validateForm({
				id: 'locks',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{ $type: 'combobox', id: 'flavour', name: 'flavour', label: 'Flavour', options, multiple },
						],
					},
				],
			});
			const tree = (next: Lock) => (
				<LockProvider lock={next}>
					<FormRenderer engine={spied} config={config} />
				</LockProvider>
			);
			const { rerender } = render(tree({}));
			await userEvent.click(screen.getByRole(multiple ? 'button' : 'combobox', { name: 'Flavour' }));
			await screen.findByRole('listbox');
			await userEvent.keyboard('{ArrowDown}');

			rerender(tree({ [lock]: true }));

			await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
			await userEvent.keyboard('{Enter}');
			await new Promise((resolve) => setTimeout(resolve, 100));
			expect(picked).not.toHaveBeenCalled();
		},
	);
});

test.each([
	['open', {}, 1],
	['disabled', { disabled: true }, 0],
	['read-only', { readOnly: true }, 0],
] as const)('a chip of a %s Base UI multiple combobox removes only while it can change', async (_, lock, calls) => {
	picked.mockClear();
	render(
		<LockProvider lock={lock}>
			<FormRenderer
				engine={spied}
				config={spied.validateForm({
					id: 'locks',
					steps: [
						{
							id: 'main',
							title: 'Main',
							elements: [
								{
									$type: 'combobox',
									id: 'flavour',
									name: 'flavour',
									label: 'Flavour',
									options,
									multiple: true,
								},
							],
						},
					],
				})}
				defaultValues={{ flavour: ['a'] }}
			/>
		</LockProvider>,
	);

	await userEvent.click(screen.getByRole('button', { name: 'Remove' }), { force: true });

	expect(picked).toHaveBeenCalledTimes(calls);
});
