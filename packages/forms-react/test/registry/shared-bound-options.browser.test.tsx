import { act, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { useEffect } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, defineDerivation, defineInput } from '@schema-engine/forms';
import { ComboboxElementContract, SelectElementContract } from '@schema-engine/forms/default-elements';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { CheckboxGroupElementRegistration } from '@/components/schema-engine/forms/inputs/form-checkbox-group.registration';
import { ComboboxElementRegistration } from '@/components/schema-engine/forms/inputs/form-combobox.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { RadioElementRegistration } from '@/components/schema-engine/forms/inputs/form-radio.registration';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { FormRenderer } from '@/components/internals/form-renderer';
import { useFormContext } from '@/hooks';
import { FormSelect } from '@/components/schema-engine/forms/inputs/form-select';
import type { SelectFieldProps } from '@/components/schema-engine/forms/inputs/form-select.types';
import { FormCombobox } from '@/components/schema-engine/forms/inputs/form-combobox';
import type { ComboboxFieldProps } from '@/components/schema-engine/forms/inputs/form-combobox.types';

const BREEDS = {
	dog: [{ value: 'lab', label: 'Labrador' }],
	cat: [{ value: 'siamese', label: 'Siamese' }],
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
				const list =
					inputs.animal === 'cat'
						? [
								{ value: 'siamese', label: 'Siamese' },
								{ value: 'persian', label: 'Persian' },
							]
						: BREEDS.dog;
				calls.push({
					resolve: (disabled) =>
						resolve([...(disabled ? [{ value: disabled, label: disabled, disabled: true }] : []), ...list]),
					reject: () => reject(new Error('offline')),
				});
			}),
	});
	return { calls, registration };
}

const elements = [
	InputElementRegistration,
	SubmitButtonElementRegistration,
	RadioElementRegistration,
	SelectElementRegistration,
	ComboboxElementRegistration,
	CheckboxGroupElementRegistration,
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

describe.each([
	['radio', 'lab'],
	['select', 'lab'],
	['combobox', 'lab'],
	['checkbox-group', ['lab']],
])('the registry %s with options bound to a derivation', ($type, chosen) => {
	const config = engine.validateForm({
		id: `shared-bound-${$type}`,
		derivations: [{ $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } }],
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{ $type: 'input', id: 'animal', name: 'animal', label: 'Animal' },
					{ $type, id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } },
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});

	test('hydrates a choice its list does not hold without a warning, keeps it and refuses it until the list holds it', async () => {
		const onSubmit = vi.fn();
		const tree = (
			<FormRenderer
				engine={engine}
				config={config}
				defaultValues={{ animal: 'cat', breed: chosen }}
				onSubmit={onSubmit}
			/>
		);
		const host = document.createElement('div');
		host.innerHTML = renderToString(tree);
		document.body.append(host);
		const logged = vi.spyOn(console, 'error');

		await act(async () => {
			render(tree, { container: host, hydrate: true });
		});
		expect(logged).not.toHaveBeenCalled();

		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(onSubmit).not.toHaveBeenCalled();

		await userEvent.fill(screen.getByRole('textbox', { name: 'Animal' }), 'dog');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'dog', breed: chosen });

		logged.mockRestore();
		host.remove();
	});
});

const typeAnimal = (value: string) => userEvent.fill(screen.getByRole('textbox', { name: 'Animal' }), value);

/** The labels of what the control shows as chosen. */
const chosenIn = {
	radio: () => checkedOf('radio'),
	select: () =>
		[
			screen.getByRole('combobox', { name: 'Breed' }).querySelector('[data-slot="select-value"]')?.textContent,
		].filter(Boolean),
	combobox: () => [screen.getByRole<HTMLInputElement>('combobox', { name: 'Breed' }).value].filter(Boolean),
	'checkbox-group': () => checkedOf('checkbox'),
};

/** The labels of the code lists whose control of `role` is checked. */
function checkedOf(role: 'radio' | 'checkbox') {
	return ['One', 'Two', 'Uno', 'Dos'].filter((name) => screen.queryByRole(role, { name, checked: true }));
}

test.each([
	['radio', 1, ['One'], ['Uno']],
	['select', 1, ['One'], ['Uno']],
	['combobox', 1, ['One'], ['Uno']],
	['checkbox-group', [1], ['One'], ['Uno']],
] as const)(
	'the registry %s shows the option spelled like its value as chosen, keeps the value and has the form refuse it',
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
		await expect.poll(chosenIn[$type]).toEqual(before);

		await typeAnimal('cat');
		await new Promise((resolve) => setTimeout(resolve, 100));

		await expect.poll(chosenIn[$type]).toEqual(after);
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
	['radio', 1, ['Uno']],
	['select', 1, ['Uno']],
	['combobox', 1, ['Uno']],
	['checkbox-group', [1], ['Uno']],
] as const)('the registry %s shows it on a disabled control as well', async ($type, chosen, shown) => {
	render(
		<FormRenderer
			engine={engine}
			config={boundForm($type, 'codes-of', undefined, engine, true)}
			defaultValues={{ animal: 'cat', breed: chosen }}
			onSubmit={vi.fn()}
		/>,
	);

	await expect.poll(chosenIn[$type]).toEqual(shown);
});

test('the chip of a choice of another type in the registry select removes it', async () => {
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
	'a pick in the registry %s writes the value the option declares for a choice of another type',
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
	'a pick in the registry %s holding several choices its list dropped writes those its list has',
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

		await pick($type, 'Siamese');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', breed: ['siamese'] });
	},
);

/** Picks the option of `name` as a visitor does. */
async function pick($type: string, name: string) {
	if ($type === 'checkbox-group') {
		await userEvent.click(screen.getByRole('checkbox', { name }));
		return;
	}
	const trigger = screen.getByRole('combobox', { name: 'Breed' });
	await userEvent.click(trigger);
	await userEvent.click(await screen.findByRole('option', { name }));
	/* A list of one choice has closed on the pick, and Escape on a closed combobox clears it. */
	if (trigger.getAttribute('aria-expanded') === 'true') await userEvent.keyboard('{Escape}');
}

describe.each([
	['select', true],
	['combobox', true],
	['checkbox-group', undefined],
] as const)('the registry %s holding several choices', ($type, multiple) => {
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
			const kept = within(screen.getByText('lab')).getByRole('button');
			expect(kept).toHaveAttribute('aria-disabled', 'true');
			const before = picked.mock.calls.length;
			await userEvent.click(kept, { force: true });
			act(() => screen.getByText('lab').focus());
			await userEvent.keyboard('{Delete}{Backspace}');
			await userEvent.click(within(screen.getByText('Siamese')).getByRole('button'));
			await userEvent.click(within(screen.getByText('Persian')).getByRole('button'));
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

/** The list reaching the control, after which it has had its say about the value it holds. */
const listSettles = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 100)));

test.each([
	['select', undefined, 'lab', 'siamese'],
	['select', true, ['lab'], ['siamese']],
	['combobox', undefined, 'lab', 'siamese'],
	['combobox', true, ['lab'], ['siamese']],
] as const)(
	'a list that changes under the registry %s (several: %s) writes nothing into the form',
	async ($type, multiple, initial, picked) => {
		let breed: unknown = initial;
		render(
			<FormRenderer
				engine={engine}
				config={boundForm($type, 'breeds-of', multiple)}
				defaultValues={{ animal: 'dog', breed: initial }}
				onChange={(data) => {
					breed = data.breed;
				}}
				onSubmit={vi.fn()}
			/>,
		);
		/* The control checks its value against a list it has rendered once. */
		await userEvent.click(screen.getByRole('combobox', { name: 'Breed' }));
		await screen.findByRole('listbox');
		await userEvent.keyboard('{Escape}');

		await typeAnimal('cat');
		await listSettles();
		expect(breed).toEqual(initial);

		await pick($type, 'Siamese');
		await typeAnimal('dog');
		await listSettles();
		expect(breed).toEqual(picked);
	},
);

/** Changes the animal from code: an open list covers the page, so a user cannot. */
function AnimalFromCode() {
	const { setValue } = useFormContext();
	useEffect(() => {
		const change = () => setValue('animal', 'cat');
		window.addEventListener('test:cat', change);
		return () => window.removeEventListener('test:cat', change);
	}, [setValue]);
	return null;
}

test.each([
	['select', undefined, 'lab', 'siamese'],
	['select', undefined, undefined, 'siamese'],
	['select', true, ['lab'], ['siamese']],
	['combobox', undefined, 'lab', 'siamese'],
	['combobox', true, ['lab'], ['siamese']],
] as const)(
	'a list that changes while the registry %s (several: %s) shows it, holding %s, stays open and takes a pick',
	async ($type, multiple, initial, picked) => {
		let breed: unknown = initial;
		render(
			<FormRenderer
				engine={engine}
				config={boundForm($type, 'breeds-of', multiple)}
				defaultValues={{ animal: 'dog', breed: initial }}
				onChange={(data) => {
					breed = data.breed;
				}}
				onSubmit={vi.fn()}
			>
				<AnimalFromCode />
			</FormRenderer>,
		);
		const trigger = screen.getByRole('combobox', { name: 'Breed' });
		await userEvent.click(trigger);
		await screen.findByRole('option', { name: 'Labrador' });
		if ($type === 'select') {
			await expect.poll(() => screen.getByRole('listbox').contains(document.activeElement)).toBe(true);
			await listSettles();
		}
		await userEvent.keyboard('{ArrowDown}');

		act(() => void window.dispatchEvent(new Event('test:cat')));
		const siamese = await screen.findByRole('option', { name: 'Siamese' });
		await listSettles();

		expect(trigger).toHaveAttribute('aria-expanded', 'true');
		expect(document.activeElement).not.toBe(document.body);
		expect(breed).toEqual(initial);

		await userEvent.click(siamese);
		await expect.poll(() => breed).toEqual(picked);
	},
);
