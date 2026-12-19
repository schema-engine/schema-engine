import { fireEvent, render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import { createFormEngine, defineInput } from '@schema-engine/forms';
import { SelectElementContract } from '@schema-engine/forms/default-elements';
import { FormSelect } from '@/components/schema-engine/forms/inputs/form-select';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import type { SelectFieldProps } from '@/components/schema-engine/forms/inputs/form-select.types';
import { FormRenderer } from '@/components/internals/form-renderer';
import { type Lock, lockable, LockProvider } from '../helpers/lockable';
import { stalledBreeds } from '../helpers/stalled-breeds';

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

const picked = vi.fn();
const Spied = lockable((props: SelectFieldProps) => <FormSelect {...props} onChange={picked} />);
const spied = createFormEngine({ elements: [defineInput({ ...SelectElementContract, render: Spied })] });

/** A select whose element's own `onChange` is `picked`, and a way to lock it while it is on screen. */
function renderSpied(multiple: boolean, lock: Lock = {}) {
	picked.mockClear();
	const config = spied.validateForm({
		id: 'locks',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [{ $type: 'select', id: 'pick', name: 'pick', label: 'Pick', options, multiple }],
			},
		],
	});
	const tree = (next: Lock) => (
		<LockProvider lock={next}>
			<FormRenderer engine={spied} config={config} defaultValues={{ pick: multiple ? [1] : 1 }} />
		</LockProvider>
	);
	const { rerender } = render(tree(lock));
	return (next: Lock) => rerender(tree(next));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

describe.each([
	['single', false],
	['multiple', true],
])('the %s Radix select', (_, multiple) => {
	test.each(['disabled', 'readOnly'])(
		'closes its list and writes nothing when it turns %s while open',
		async (lock) => {
			const relock = renderSpied(multiple);
			await userEvent.tab();
			await userEvent.keyboard('{Enter}');
			await expect.poll(() => document.activeElement).toBe(await screen.findByRole('option', { name: 'Alpha' }));
			await userEvent.keyboard('{ArrowDown}');

			relock({ [lock]: true });

			await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
			await userEvent.keyboard('{Enter}');
			await settle();
			await userEvent.keyboard('{ArrowDown}{Enter}');
			await settle();
			expect(picked).not.toHaveBeenCalled();
		},
	);
});

test.each(['disabled', 'readOnly'])('a chip of a %s Radix multiple select removes nothing and says so', (lock) => {
	renderSpied(true, { [lock]: true });
	const remove = screen.getByRole('button', { name: 'Remove Alpha' });

	expect(remove).toHaveAttribute('aria-disabled', 'true');
	fireEvent.click(remove);
	expect(picked).not.toHaveBeenCalled();
});

const bound = createFormEngine({
	elements: [InputElementRegistration, SelectElementRegistration],
	derivations: [stalledBreeds],
});

test('a pick in the Radix multiple select keeps the choices its list lacks or disables while the next one is coming', async () => {
	let values: Record<string, unknown> = {};
	render(
		<FormRenderer
			engine={bound}
			config={bound.validateForm({
				id: 'bound',
				derivations: [{ $type: 'stalled-breeds', id: 'list', inputs: { animal: 'animal' } }],
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{ $type: 'input', id: 'animal', name: 'animal', label: 'Animal' },
							{
								$type: 'select',
								id: 'breed',
								name: 'breed',
								label: 'Breed',
								options: { $from: 'list' },
								multiple: true,
							},
						],
					},
				],
			})}
			defaultValues={{ animal: 'cat', breed: ['lab', 'pug'] }}
			onChange={(data) => {
				values = data;
			}}
		/>,
	);
	await screen.findByRole('button', { name: 'Remove Labrador' });
	await userEvent.fill(screen.getByRole('textbox', { name: 'Animal' }), 'dog');

	screen.getByRole('combobox').focus();
	await userEvent.keyboard('{Enter}');
	await userEvent.click(await screen.findByRole('option', { name: 'Siamese' }));

	await expect.poll(() => values.breed).toEqual(['lab', 'pug', 'siamese']);
});
