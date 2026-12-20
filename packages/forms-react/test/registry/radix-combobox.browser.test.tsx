import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, defineDerivation, defineInput } from '@schema-engine/forms';
import { ComboboxElementContract } from '@schema-engine/forms/default-elements';
import {
	Combobox,
	ComboboxChip,
	ComboboxChips,
	ComboboxClear,
	ComboboxContent,
	ComboboxInput,
	ComboboxList,
} from '../../../../registry/radix/primitives/combobox';
import { keepClosedPopupsMounted } from '../helpers/keep-closed-popups-mounted';
import { schemaFormRegistrations } from '@/components/schema-engine/forms/registrations';
import { FormCombobox } from '@/components/schema-engine/forms/inputs/form-combobox';
import type { ComboboxFieldProps } from '@/components/schema-engine/forms/inputs/form-combobox.types';
import { FormRenderer } from '@/components/internals/form-renderer';
import { type Lock, lockable, LockProvider } from '../helpers/lockable';

/**
 * The Radix port ships the shared combobox with its own primitive, over the app's shadcn `command`, which wraps cmdk.
 *
 * @remarks The config alias resolves the primitive to the Base UI port, whose export names the Radix one shares, and `@/components/ui/command` to a stub that does not filter, so a browser-mode `vi.mock` stands in for both, the second with shadcn's Radix `command`.
 */
vi.mock(
	'@/components/ui/schema-engine/components/combobox',
	async () => await import('../../../../registry/radix/primitives/combobox'),
);
vi.mock('@/components/ui/command', () => import('../../../../registry/radix/ui-stubs/command'));

/** The popup needs Radix's own positioning, so shadcn's Radix `popover` stands in for the Base UI shaped stub. */
vi.mock('@/components/ui/popover', () => import('../../../../registry/radix/ui-stubs/popover'));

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
	test.each([
		['single', false],
		['multiple', true],
	])('names the popup of the %s combobox and its list by the field', async (_, multiple) => {
		renderCombobox(vi.fn(), { multiple, label: 'Sorte' });

		await userEvent.click(screen.getByRole(multiple ? 'button' : 'combobox', { name: 'Sorte' }));

		expect(await screen.findByRole('dialog', { name: 'Sorte' })).toBeVisible();
		expect(screen.getByRole('listbox', { name: 'Sorte' })).toBeVisible();
		expect(document.body.innerHTML).not.toContain('Suggestions');
	});

	test('marks the chosen options of its multiple list as checked', async () => {
		renderCombobox(vi.fn(), { multiple: true }, { flavour: [2] });

		await userEvent.click(screen.getByRole('button', { name: 'Flavour' }));

		expect(await screen.findByRole('listbox')).not.toHaveAttribute('aria-multiselectable');
		const one = await screen.findByRole('option', { name: 'One star' });
		expect(one).toHaveAttribute('aria-checked', 'false');
		expect(screen.getByRole('option', { name: 'Two stars' })).toHaveAttribute('aria-checked', 'true');

		await userEvent.click(one);

		await expect.poll(() => one.getAttribute('aria-checked')).toBe('true');
	});

	test('leaves the options of its single list without a checked state', async () => {
		renderCombobox(vi.fn(), {}, { flavour: 2 });

		await userEvent.click(screen.getByRole('combobox'));

		expect(await screen.findByRole('option', { name: 'Two stars' })).not.toHaveAttribute('aria-checked');
	});

	test('names the button of the multiple combobox by the field label, and adds no second combobox', () => {
		renderCombobox(vi.fn(), { multiple: true, label: 'Sorte' });

		expect(screen.getByRole('button', { name: 'Sorte' })).toHaveAttribute('aria-expanded', 'false');
		expect(screen.queryByRole('combobox')).toBeNull();
	});

	test('opens the multiple list in view from its button, and Escape returns focus there', async () => {
		renderCombobox(vi.fn(), { multiple: true });
		const trigger = screen.getByRole('button', { name: 'Flavour' });

		await userEvent.click(trigger);
		const popup = await screen.findByRole('dialog');

		await expect.poll(() => popup.getBoundingClientRect().top).toBeGreaterThan(trigger.getBoundingClientRect().top);
		await userEvent.keyboard('{Escape}');
		await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
		expect(trigger).toHaveFocus();
	});

	test('a keyboard user opens the multiple list, picks an option and leaves it', async () => {
		const onSubmit = renderCombobox(vi.fn(), { multiple: true });

		await userEvent.tab();
		await expect.poll(() => document.activeElement).toBe(screen.getByPlaceholderText('Search...'));
		await userEvent.keyboard('{ArrowDown}{Enter}{Escape}');
		await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
		expect(screen.getByRole('button', { name: 'Flavour' })).toHaveFocus();
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ flavour: [2] });
	});

	test('removing a chip leaves the list closed', async () => {
		renderCombobox(vi.fn(), { multiple: true }, { flavour: [1] });

		await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

		await expect.poll(() => screen.queryByRole('button', { name: 'Remove' })).toBeNull();
		expect(screen.queryByRole('dialog')).toBeNull();
	});

	test('a chip removes its own option, whose value differs from its label', async () => {
		const onSubmit = renderCombobox(vi.fn(), { multiple: true }, { flavour: [1, 2] });

		await userEvent.click(screen.getAllByRole('button', { name: 'Remove' })[1]!);
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ flavour: [1] });
	});

	test('disables the chip button of a disabled choice only while its list is not ready', async () => {
		const answers: Array<() => void> = [];
		const flavours = defineDerivation({
			$type: 'flavours',
			metadata: { name: 'Flavours from a server' },
			schema: z.strictObject({}),
			input: z.strictObject({ shop: z.string() }),
			output: z.array(z.strictObject({ value: z.string(), label: z.string(), disabled: z.boolean() })),
			async: true,
			derive: () =>
				new Promise<Array<{ value: string; label: string; disabled: boolean }>>((resolve) => {
					answers.push(() => resolve([{ value: 'mint', label: 'Mint', disabled: true }]));
				}),
		});
		const from = createFormEngine({ elements: schemaFormRegistrations, derivations: [flavours] });
		const config = from.validateForm({
			id: 'bound',
			derivations: [{ $type: 'flavours', id: 'list', inputs: { shop: 'shop' } }],
			steps: [
				{
					id: 'main',
					title: 'Main',
					elements: [
						{ $type: 'input', id: 'shop', name: 'shop', label: 'Shop' },
						{
							$type: 'combobox',
							id: 'flavour',
							name: 'flavour',
							label: 'Flavour',
							multiple: true,
							options: { $from: 'list' },
						},
					],
				},
			],
		});
		render(<FormRenderer engine={from} config={config} defaultValues={{ shop: 'north', flavour: ['mint'] }} />);
		await expect.poll(() => answers.length).toBe(1);
		await act(async () => answers[0]!());
		const remove = () => within(screen.getByText('Mint')).getByRole('button', { name: 'Remove' });
		expect(remove()).toBeEnabled();

		await userEvent.fill(screen.getByRole('textbox', { name: 'Shop' }), 'south');

		await expect.poll(() => answers.length).toBe(2);
		expect(remove()).toBeDisabled();
	});

	test('the chips of a disabled combobox remove nothing', async () => {
		renderCombobox(vi.fn(), { multiple: true, disabled: true }, { flavour: [1] });

		expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
	});

	test.each([
		['disabled', { disabled: true }],
		['read-only', { readOnly: true }],
	])('%s, a press on the box of its chips opens no list and its chip cannot be removed', async (_, state) => {
		renderCombobox(vi.fn(), { multiple: true, ...state }, { flavour: [1] });

		await userEvent.click(screen.getByText('One star'));

		expect(screen.queryByRole('dialog')).toBeNull();
		expect(screen.queryByRole('option')).toBeNull();
		expect(screen.getByRole('button', { name: 'Remove' })).toBeDisabled();
	});

	test.each([
		['disabled', { disabled: true }],
		['read-only', { readOnly: true }],
	])('locked %s while open, it selects nothing as its list leaves the screen', async (_, state) => {
		keepClosedPopupsMounted();
		const onValueChange = vi.fn();
		const tree = (locked: object) => (
			<Combobox {...locked} items={['apple', 'pear']} onValueChange={onValueChange}>
				<ComboboxInput />
				<ComboboxContent>
					<ComboboxList />
				</ComboboxContent>
			</Combobox>
		);
		const view = render(tree({}));
		const trigger = screen.getByRole('combobox');
		await userEvent.click(trigger);
		await screen.findByRole('option', { name: 'apple' });

		view.rerender(tree(state));
		expect(screen.getByRole('option', { name: 'apple', hidden: true })).toBeInTheDocument();
		await userEvent.keyboard('{Enter}');
		screen.getByRole('option', { name: 'pear', hidden: true }).click();

		expect(onValueChange).not.toHaveBeenCalled();
		view.rerender(tree({}));
		expect(trigger).toHaveAttribute('aria-expanded', 'false');
	});

	test('the single combobox is named by the labelId it takes', () => {
		render(
			<>
				<span id="flavour-label">Sorte</span>
				<Combobox>
					<ComboboxInput labelId="flavour-label" />
				</Combobox>
			</>,
		);

		expect(screen.getByRole('combobox')).toHaveAccessibleName('Sorte');
	});

	test.each([
		['disabled', { disabled: true }],
		['read-only', { readOnly: true }],
	])('%s, a clear button writes nothing', async (_, state) => {
		const onValueChange = vi.fn();
		render(
			<Combobox {...state} multiple value={[1]} onValueChange={onValueChange}>
				<ComboboxClear aria-label="Reset" />
			</Combobox>,
		);

		await userEvent.click(screen.getByRole('button', { name: 'Reset' }), { force: true });

		expect(onValueChange).not.toHaveBeenCalled();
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

describe("the Radix combobox's chips", () => {
	const items = [
		{ value: 1, label: 'One star' },
		{ value: 2, label: 'Two stars' },
	];

	function renderChips(chips: React.ReactNode, onValueChange = vi.fn(), group: Record<string, unknown> = {}) {
		render(
			<Combobox
				multiple
				value={items}
				onValueChange={onValueChange}
				itemToStringValue={(item: (typeof items)[number]) => String(item.value)}
			>
				<ComboboxChips {...group}>{chips}</ComboboxChips>
			</Combobox>,
		);
		return onValueChange;
	}

	test('a chip given its value removes that value, in whatever order the chips render', async () => {
		const onValueChange = renderChips(
			items.toReversed().map((item) => (
				<ComboboxChip key={item.value} value={item}>
					{item.label}
				</ComboboxChip>
			)),
		);

		await userEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]!);

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([items[0]]);
	});

	test('marks its chips and their box with their default data-slot', () => {
		renderChips(<ComboboxChip>One star</ComboboxChip>);

		expect(document.querySelector<HTMLElement>('[data-slot="combobox-chips"]')).toContainElement(
			document.querySelector<HTMLElement>('[data-slot="combobox-chip"]'),
		);
	});

	test("keeps the caller's data-slot on its parts, calls onRemove and still removes", async () => {
		const onRemove = vi.fn();
		const onValueChange = renderChips(
			<ComboboxChip data-slot="mine" onRemove={onRemove}>
				One star
			</ComboboxChip>,
			vi.fn(),
			{ 'data-slot': 'mine' },
		);

		expect(document.querySelectorAll('[data-slot="mine"]')).toHaveLength(2);
		await userEvent.click(screen.getByRole('button', { name: 'Remove' }));

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([items[1]]);
		expect(onRemove).toHaveBeenCalledOnce();
	});
});

const picked = vi.fn();
const LockedCombobox = lockable((props: ComboboxFieldProps) => <FormCombobox {...props} onChange={picked} />);
const spied = createFormEngine({ elements: [defineInput({ ...ComboboxElementContract, render: LockedCombobox })] });

describe.each([
	['single', false],
	['multiple', true],
])('the %s Radix combobox', (_, multiple) => {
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
							{
								$type: 'combobox',
								id: 'flavour',
								name: 'flavour',
								label: 'Flavour',
								options: stars,
								multiple,
							},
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
