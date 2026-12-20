import { render, screen } from '@testing-library/react';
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

/** A select's list is a portal, so the real Base UI select the Storybook project uses stands in for the stub. */
vi.mock('@/components/ui/select', () => import('../../.storybook/ui/select'));

const engine = createFormEngine({ elements: [SelectElementRegistration, SubmitButtonElementRegistration] });

const options = [
	{ value: 'a', label: 'Alpha' },
	{ value: 'b', label: 'Beta' },
];

function renderSelect(chosen: string[]) {
	const onSubmit = vi.fn();
	render(
		<FormRenderer
			engine={engine}
			config={engine.validateForm({
				id: 'many',
				steps: [
					{
						id: 'main',
						title: 'Main',
						elements: [
							{ $type: 'select', id: 'pick', name: 'pick', label: 'Pick', options, multiple: true },
							{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
						],
					},
				],
			})}
			defaultValues={{ pick: chosen }}
			onSubmit={onSubmit}
		/>,
	);
	return onSubmit;
}

const option = (name: string) => screen.getByRole('option', { name });

test('a keyboard user deselects a chosen option of a multiple select through its list', async () => {
	const onSubmit = renderSelect(['a', 'b']);

	await userEvent.tab();
	expect(screen.getByRole('combobox')).toHaveFocus();
	await userEvent.keyboard('{Enter}');
	await screen.findByRole('listbox');
	await userEvent.keyboard('{Home}');
	await expect.poll(() => document.activeElement).toBe(screen.getByRole('option', { name: 'Alpha' }));
	await userEvent.keyboard('{Enter}');
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
	await userEvent.click(screen.getByRole('button', { name: 'Send' }));

	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	expect(onSubmit.mock.calls[0]?.[0]).toEqual({ pick: ['b'] });
});

test('the list says which options are chosen and stays open, on the picked option, over picks', async () => {
	renderSelect(['b']);

	await userEvent.tab();
	await userEvent.keyboard('{Enter}');
	const list = await screen.findByRole('listbox');

	expect(list).toHaveAttribute('aria-multiselectable', 'true');
	expect(option('Alpha')).toHaveAttribute('aria-selected', 'false');
	expect(option('Beta')).toHaveAttribute('aria-selected', 'true');

	await userEvent.keyboard('{Home}');
	await expect.poll(() => document.activeElement).toBe(option('Alpha'));
	await userEvent.keyboard('{Enter}');

	await expect.poll(() => option('Alpha').getAttribute('aria-selected')).toBe('true');
	expect(screen.getByRole('listbox')).toBe(list);
	expect(option('Alpha')).toHaveFocus();
});

const picked = vi.fn();
const Spied = lockable((props: SelectFieldProps) => <FormSelect {...props} onChange={picked} />);
const spied = createFormEngine({ elements: [defineInput({ ...SelectElementContract, render: Spied })] });

/** A select whose element's own `onChange` is `picked`, and a way to lock it while it is on screen. */
function renderSpied(multiple: boolean) {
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
			<FormRenderer engine={spied} config={config} defaultValues={{ pick: multiple ? ['a'] : 'a' }} />
		</LockProvider>
	);
	const { rerender } = render(tree({}));
	return (next: Lock) => rerender(tree(next));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

describe.each([
	['single', false],
	['multiple', true],
])('the %s Base UI select', (_, multiple) => {
	test.each(['disabled', 'readOnly'])(
		'closes its list and writes nothing when it turns %s while open',
		async (lock) => {
			const relock = renderSpied(multiple);
			await userEvent.tab();
			await userEvent.keyboard('{Enter}');
			await screen.findByRole('listbox');
			await userEvent.keyboard('{End}');
			await expect.poll(() => document.activeElement).toBe(option('Beta'));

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

const bound = createFormEngine({
	elements: [InputElementRegistration, SelectElementRegistration],
	derivations: [stalledBreeds],
});

test('a pick in the Base UI multiple select keeps the choices its list lacks or disables while the next one is coming', async () => {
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
