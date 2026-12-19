import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { ReactNode } from 'react';
import * as z from 'zod/mini';
import { createFormEngine, defineDerivation, defineInput } from '@schema-engine/forms';
import {
	CheckboxGroupElementContract,
	ComboboxElementContract,
	RadioElementContract,
	SelectElementContract,
} from '@schema-engine/forms/default-elements';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import type { SelectFieldProps } from '@/components/schema-engine/forms/inputs/form-select.types';
import type { ComboboxFieldProps } from '@/components/schema-engine/forms/inputs/form-combobox.types';
import { FormRadio } from '../../../../registry/aria/overlays/forms/inputs/form-radio';
import { FormSelect } from '../../../../registry/aria/overlays/forms/inputs/form-select';
import { FormCombobox } from '../../../../registry/aria/overlays/forms/inputs/form-combobox';
import { FormCheckboxGroup } from '../../../../registry/aria/overlays/forms/inputs/form-checkbox-group';

/** The shadcn React Aria `ui` components the aria overlays bind to: see `aria-choice-values.browser.test.tsx`. */
vi.mock('@/components/ui/radio-group', async () => {
	const rac = await import('react-aria-components');
	return { RadioGroup: rac.RadioGroup, RadioGroupItem: rac.Radio };
});
vi.mock('@/components/ui/checkbox', async () => {
	const rac = await import('react-aria-components');
	return { Checkbox: rac.Checkbox };
});
vi.mock('@/components/ui/select', async () => {
	const rac = await import('react-aria-components');
	return {
		Select: rac.Select,
		SelectTrigger: rac.Button,
		SelectValue: rac.SelectValue,
		SelectContent: ({ children }: { children?: ReactNode }) => (
			<rac.Popover>
				<rac.ListBox>{children}</rac.ListBox>
			</rac.Popover>
		),
		SelectItem: rac.ListBoxItem,
	};
});

const BREEDS = {
	dog: [
		{ value: 'lab', label: 'Labrador' },
		{ value: 'pug', label: 'Pug' },
	],
	cat: [
		{ value: 'siamese', label: 'Siamese' },
		{ value: 'persian', label: 'Persian' },
	],
};

const breedsOf = defineDerivation({
	$type: 'breeds-of',
	metadata: { name: 'Breeds of an animal' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(z.strictObject({ value: z.string(), label: z.string() })),
	derive: ({ inputs }) => [...BREEDS[inputs.animal]],
});

/** Two lists whose options are spelled alike and hold values of different types. */
const codesOf = defineDerivation({
	$type: 'codes-of',
	metadata: { name: 'Codes of an animal' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(z.strictObject({ value: z.union([z.string(), z.number()]), label: z.string() })),
	derive: ({ inputs }) =>
		inputs.animal === 'dog'
			? [
					{ value: 1, label: 'One' },
					{ value: 2, label: 'Two' },
				]
			: [
					{ value: '1', label: 'Uno' },
					{ value: '2', label: 'Dos' },
				],
});

/** The breeds of a dog, the first of which cannot be chosen for a cat. */
const stockedOf = defineDerivation({
	$type: 'stocked-of',
	metadata: { name: 'Breeds in stock' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(z.strictObject({ value: z.string(), label: z.string(), disabled: z.boolean() })),
	derive: ({ inputs }) => [
		{ value: 'lab', label: 'Labrador', disabled: inputs.animal === 'cat' },
		{ value: 'pug', label: 'Pug', disabled: false },
	],
});

/** The breeds of an animal from a server the test answers, with `disabled` as the value of one that cannot be chosen. */
function slowBreeds() {
	const calls: Array<{ resolve(disabled?: string): void; reject(): void }> = [];
	const registration = defineDerivation({
		$type: 'slow-breeds',
		metadata: { name: 'Breeds from a server' },
		schema: z.strictObject({}),
		input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
		output: z.array(z.strictObject({ value: z.string(), label: z.string(), disabled: z.optional(z.boolean()) })),
		async: true,
		derive: ({ inputs }) =>
			new Promise<Array<{ value: string; label: string; disabled?: boolean }>>((resolve, reject) => {
				calls.push({
					resolve: (disabled) =>
						resolve([
							...(disabled ? [{ value: disabled, label: disabled, disabled: true }] : []),
							...BREEDS[inputs.animal],
						]),
					reject: () => reject(new Error('offline')),
				});
			}),
	});
	return { calls, registration };
}

const elements = [
	InputElementRegistration,
	SubmitButtonElementRegistration,
	defineInput({ ...RadioElementContract, render: FormRadio }),
	defineInput({ ...SelectElementContract, render: FormSelect }),
	defineInput({ ...ComboboxElementContract, render: FormCombobox }),
	defineInput({ ...CheckboxGroupElementContract, render: FormCheckboxGroup }),
];

const engine = createFormEngine({ elements, derivations: [breedsOf, codesOf, stockedOf] });

/** A form with one choice bound to `source`, and the field its list follows. */
const boundForm = ($type: string, source: string, multiple?: true, from = engine, disabled?: true) =>
	from.validateForm({
		id: `${source}-${$type}`,
		derivations: [{ $type: source, id: 'list', inputs: { animal: 'animal' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'animal', name: 'animal', label: 'Animal' },
					{
						$type,
						id: 'breed',
						name: 'breed',
						label: 'Breed',
						options: { $from: 'list' },
						...(multiple && { multiple }),
						...(disabled && { disabled }),
					},
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});

/** One choice element bound to the breeds, and how to read the options it shows. */
interface Case {
	$type: string;
	chosen: string | string[];
	submits: string | string[];
	options: () => Promise<string[]>;
}

const names = (found: HTMLElement[]) => found.map((element) => element.textContent ?? '');
const breedNames = Object.values(BREEDS).flatMap((list) => list.map((breed) => breed.label));
const present = (role: 'radio' | 'checkbox') =>
	breedNames.filter((name) => screen.queryByRole(role, { name }) !== null);

const cases: Case[] = [
	{
		$type: 'radio',
		chosen: 'lab',
		submits: 'lab',
		options: async () => present('radio'),
	},
	{
		$type: 'checkbox-group',
		chosen: ['lab'],
		submits: ['lab'],
		options: async () => present('checkbox'),
	},
	{
		$type: 'select',
		chosen: 'lab',
		submits: 'lab',
		options: async () => {
			await userEvent.click(screen.getByRole('button', { name: /Breed/ }));
			const shown = names(await screen.findAllByRole('option'));
			await userEvent.keyboard('{Escape}');
			return shown;
		},
	},
	{
		$type: 'combobox',
		chosen: 'lab',
		submits: 'lab',
		options: async () => {
			await userEvent.click(screen.getByRole('combobox', { name: 'Breed' }));
			await userEvent.keyboard('{ArrowDown}');
			const shown = names(await screen.findAllByRole('option'));
			await userEvent.keyboard('{Escape}');
			return shown;
		},
	},
];

const formOf = ($type: string) =>
	engine.validateForm({
		id: `bound-${$type}`,
		derivations: [{ $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'animal', name: 'animal', label: 'Animal' },
					{ $type: $type, id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});

const defaults = (chosen: string | string[]) => ({ animal: 'dog', breed: chosen });

afterEach(() => {
	vi.restoreAllMocks();
});

describe.each(cases)('aria $$type with options bound to a derivation', ({ $type, chosen, submits, options }) => {
	const mount = (onSubmit = vi.fn()) => {
		render(
			<FormRenderer
				engine={engine}
				config={formOf($type)}
				defaultValues={defaults(chosen)}
				onSubmit={onSubmit}
			/>,
		);
		return onSubmit;
	};

	test('shows the options the derivation answered, and the ones of the next answer when its input changes', async () => {
		mount();
		expect(await options()).toEqual(expect.arrayContaining(['Labrador', 'Pug']));

		await userEvent.fill(screen.getByRole('textbox', { name: 'Animal' }), 'cat');

		await expect.poll(options).toEqual(expect.arrayContaining(['Siamese', 'Persian']));
		expect(await options()).not.toContain('Labrador');
	});

	test('keeps a choice the new list does not hold, refuses the submission until the list holds it again', async () => {
		const onSubmit = mount();
		await userEvent.fill(screen.getByRole('textbox', { name: 'Animal' }), 'cat');
		await expect.poll(options).toContain('Siamese');

		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(onSubmit).not.toHaveBeenCalled();

		await userEvent.fill(screen.getByRole('textbox', { name: 'Animal' }), 'dog');
		await expect.poll(options).toContain('Labrador');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'dog', breed: submits });
	});

	test('hydrates a choice the list does not hold, without a warning and without writing another value', async () => {
		const tree = (
			<FormRenderer
				engine={engine}
				config={formOf($type)}
				defaultValues={{ animal: 'cat', breed: chosen }}
				onSubmit={vi.fn()}
			/>
		);
		const host = document.createElement('div');
		host.innerHTML = renderToString(tree);
		document.body.append(host);
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

		await act(async () => {
			render(tree, { container: host, hydrate: true });
		});

		expect(logged).not.toHaveBeenCalled();
		expect(host.textContent).not.toContain('Labrador');
		host.remove();
	});
});

const typeAnimal = (value: string) => userEvent.fill(screen.getByRole('textbox', { name: 'Animal' }), value);

/** The labels of the codes the control shows as chosen. */
const chosenCodes = {
	radio: () => screen.queryAllByRole('radio', { checked: true }).map((radio) => radio.getAttribute('value')),
	select: () =>
		screen.queryAllByRole('button', { name: /One|Uno/ }).map((button) => /One|Uno/.exec(button.textContent)?.[0]),
	combobox: () => [screen.getByRole<HTMLInputElement>('combobox', { name: 'Breed' }).value].filter(Boolean),
	'checkbox-group': () =>
		screen
			.queryAllByRole('checkbox', { checked: true })
			.map((box) => /One|Uno/.exec(box.closest('label')?.parentElement?.textContent ?? '')?.[0]),
};

test.each([
	['radio', 1, ['1'], ['1']],
	['select', 1, ['One'], ['Uno']],
	['combobox', 1, ['One'], ['Uno']],
	['checkbox-group', [1], ['One'], ['Uno']],
] as const)(
	'the aria %s shows the option spelled like its value as chosen, keeps the value and has the form refuse it',
	async ($type, chosen, before, after) => {
		const onSubmit = vi.fn();
		render(
			<FormRenderer
				engine={engine}
				config={boundForm($type, 'codes-of')}
				defaultValues={{ animal: 'dog', breed: chosen }}
				onSubmit={onSubmit}
			/>,
		);
		await expect.poll(chosenCodes[$type]).toEqual(before);

		await typeAnimal('cat');
		await new Promise((resolve) => setTimeout(resolve, 100));

		await expect.poll(chosenCodes[$type]).toEqual(after);
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(onSubmit).not.toHaveBeenCalled();
		await typeAnimal('dog');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'dog', breed: chosen });
	},
);

test.each([
	['radio', 1, ['1']],
	['select', 1, ['Uno']],
	['combobox', 1, ['Uno']],
	['checkbox-group', [1], ['Uno']],
] as const)('the aria %s shows it on a disabled control as well', async ($type, chosen, shown) => {
	render(
		<FormRenderer
			engine={engine}
			config={boundForm($type, 'codes-of', undefined, engine, true)}
			defaultValues={{ animal: 'cat', breed: chosen }}
			onSubmit={vi.fn()}
		/>,
	);

	await expect.poll(chosenCodes[$type]).toEqual(shown);
});

test('the chip of a choice of another type in the aria select removes it', async () => {
	const onSubmit = vi.fn();
	render(
		<FormRenderer
			engine={engine}
			config={boundForm('select', 'codes-of', true)}
			defaultValues={{ animal: 'cat', breed: [1, 2] }}
			onSubmit={onSubmit}
		/>,
	);

	const remove = await screen.findByRole('button', { name: 'Remove Uno' });
	remove.closest<HTMLElement>('button:not([aria-label="Remove Uno"])')!.focus();
	await userEvent.keyboard('{ArrowDown}');
	const listed = await screen.findByRole('option', { name: 'Uno' });
	expect(listed.querySelector('svg'), 'the list marks it as chosen').toBeTruthy();
	await userEvent.keyboard('{Escape}');
	await userEvent.click(await screen.findByRole('button', { name: 'Remove Uno' }));
	await userEvent.click(screen.getByRole('button', { name: 'Send' }));

	await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
	expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', breed: ['2'] });
});

test.each([
	['select', true],
	['combobox', true],
	['checkbox-group', undefined],
] as const)(
	'a pick in the aria %s writes the value the option declares for a choice of another type',
	async ($type, multiple) => {
		const onSubmit = vi.fn();
		render(
			<FormRenderer
				engine={engine}
				config={boundForm($type, 'codes-of', multiple)}
				defaultValues={{ animal: 'cat', breed: [1] }}
				onSubmit={onSubmit}
			/>,
		);
		await expect.poll(() => screen.queryAllByText('Uno').length).toBeGreaterThan(0);

		await pick($type, 'Dos');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', breed: ['1', '2'] });
	},
);

test.each([
	['select', true],
	['combobox', true],
	['checkbox-group', undefined],
] as const)(
	'a pick in the aria %s holding several choices its list dropped writes those its list has',
	async ($type, multiple) => {
		const onSubmit = vi.fn();
		render(
			<FormRenderer
				engine={engine}
				config={boundForm($type, 'breeds-of', multiple)}
				defaultValues={{ animal: 'dog', breed: ['lab'] }}
				onSubmit={onSubmit}
			/>,
		);
		await typeAnimal('cat');

		// The mocked checkbox has no box of its own to aim a pointer at.
		if ($type === 'checkbox-group')
			act(() => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Siamese' }).click());
		else {
			if ($type === 'combobox') {
				await userEvent.click(screen.getByRole('combobox', { name: 'Breed' }));
				await userEvent.keyboard('{ArrowDown}');
			} else await userEvent.click(screen.getByRole('button', { name: /Breed/ }));
			await userEvent.click(await screen.findByRole('option', { name: 'Siamese' }));
			await userEvent.keyboard('{Escape}');
		}
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', breed: ['siamese'] });
	},
);

/** Picks the option of `name` as a visitor does. */
async function pick($type: string, name: string) {
	// The mocked checkbox has no box of its own to aim a pointer at.
	if ($type === 'checkbox-group') {
		act(() => screen.getByRole<HTMLInputElement>('checkbox', { name }).click());
		return;
	}
	if ($type === 'combobox') {
		await userEvent.click(screen.getByRole('combobox', { name: 'Breed' }));
		await userEvent.keyboard('{ArrowDown}');
	} else {
		// Opened by key: the middle of the trigger of this unstyled page is a chip's remove button.
		act(() => screen.getByRole('button', { name: /Breed/ }).focus());
		await userEvent.keyboard('{ArrowDown}');
	}
	await userEvent.click(await screen.findByRole('option', { name }));
	await userEvent.keyboard('{Escape}');
}

describe.each([
	['select', true],
	['combobox', true],
	['checkbox-group', undefined],
] as const)('the aria %s holding several choices', ($type, multiple) => {
	test('keeps a choice the old list lacks or disables while the next one is coming or has failed', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { calls, registration } = slowBreeds();
		const picked = vi.fn();
		const from = createFormEngine({
			elements: [
				...elements.filter((element) => element.$type !== 'select' && element.$type !== 'combobox'),
				defineInput({
					...ComboboxElementContract,
					render: (props: ComboboxFieldProps) => <FormCombobox {...props} onChange={picked} />,
				}),
				defineInput({
					...SelectElementContract,
					render: (props: SelectFieldProps) => <FormSelect {...props} onChange={picked} />,
				}),
			],
			derivations: [registration],
		});
		let values: Record<string, unknown> = {};
		/** The values the form holds, in the order of their text: a control may write them in another. */
		const chosenValues = () =>
			[values.breed]
				.flat()
				.map(String)
				.toSorted((a, b) => a.localeCompare(b));
		render(
			<FormRenderer
				engine={from}
				config={boundForm($type, 'slow-breeds', multiple, from)}
				defaultValues={{ animal: 'cat', breed: ['lab', 'pug'] }}
				onChange={(data) => {
					values = data;
				}}
				onSubmit={vi.fn()}
			/>,
		);
		await expect.poll(() => calls.length).toBe(1);
		await act(async () => calls[0]!.resolve('lab'));
		await typeAnimal('dog');
		await expect.poll(() => calls.length).toBe(2);

		await pick($type, 'Siamese');
		await expect.poll(chosenValues).toEqual(['lab', 'pug', 'siamese']);
		await act(async () => calls[1]!.reject());
		await pick($type, 'Persian');
		await expect.poll(chosenValues).toEqual(['lab', 'persian', 'pug', 'siamese']);

		if ($type === 'select') {
			const kept = screen.getByRole('button', { name: 'Remove lab' });
			expect(kept).toHaveAttribute('aria-disabled', 'true');
			const before = picked.mock.calls.length;
			await userEvent.click(kept, { force: true });
			await expect.poll(chosenValues).toEqual(['lab', 'persian', 'pug', 'siamese']);
			await userEvent.click(screen.getByRole('button', { name: 'Remove Siamese' }));
			await expect.poll(chosenValues).toEqual(['lab', 'persian', 'pug']);
			expect(picked).toHaveBeenCalledTimes(before + 1);
		}
		if ($type === 'combobox') {
			const kept = screen.getByRole('button', { name: 'Remove lab' });
			expect(kept).toBeDisabled();
			const before = picked.mock.calls.length;
			await userEvent.click(kept, { force: true });
			act(() => kept.closest<HTMLElement>('[role="row"]')!.focus());
			await userEvent.keyboard('{Delete}{Backspace}');
			await userEvent.click(screen.getByRole('button', { name: 'Remove Siamese' }));
			await userEvent.click(screen.getByRole('button', { name: 'Remove Persian' }));
			await expect.poll(chosenValues).toEqual(['lab', 'pug']);
			await userEvent.click(screen.getByRole('combobox', { name: 'Breed' }));
			await userEvent.keyboard('{Escape}{Backspace}');
			expect(chosenValues()).toEqual(['lab', 'pug']);
			expect(picked).toHaveBeenCalledTimes(before + 2);
		}
	});

	test('leaves out a chosen option the new list disables when the visitor picks, so the form can be sent', async () => {
		const onSubmit = vi.fn();
		render(
			<FormRenderer
				engine={engine}
				config={boundForm($type, 'stocked-of', multiple)}
				defaultValues={{ animal: 'dog', breed: ['lab'] }}
				onSubmit={onSubmit}
			/>,
		);
		await typeAnimal('cat');

		await pick($type, 'Pug');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', breed: ['pug'] });
	});
});

describe.each([
	['select', true],
	['combobox', true],
	['checkbox-group', undefined],
] as const)('the order of the %s holding several choices', ($type, multiple) => {
	test('is the order picked', async () => {
		const onSubmit = vi.fn();
		render(
			<FormRenderer
				engine={engine}
				config={boundForm($type, 'stocked-of', multiple)}
				defaultValues={{ animal: 'dog', breed: ['pug'] }}
				onSubmit={onSubmit}
			/>,
		);

		await pick($type, 'Labrador');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'dog', breed: ['pug', 'lab'] });
	});
});
