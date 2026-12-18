import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { userEvent } from 'vitest/browser';
import { afterEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, defineDerivation } from '@schema-engine/forms';
import { SubmitButtonElementRegistration } from '@/components/schema-engine/forms/actions/submit-button.registration';
import { CheckboxGroupElementRegistration } from '@/components/schema-engine/forms/inputs/form-checkbox-group.registration';
import { ComboboxElementRegistration } from '@/components/schema-engine/forms/inputs/form-combobox.registration';
import { InputElementRegistration } from '@/components/schema-engine/forms/inputs/form-input.registration';
import { RadioElementRegistration } from '@/components/schema-engine/forms/inputs/form-radio.registration';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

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
	derive: ({ inputs }) => (inputs.animal === 'dog' ? [{ value: 1, label: 'One' }] : [{ value: '1', label: 'Uno' }]),
});

const engine = createFormEngine({
	elements: [
		InputElementRegistration,
		SubmitButtonElementRegistration,
		RadioElementRegistration,
		SelectElementRegistration,
		ComboboxElementRegistration,
		CheckboxGroupElementRegistration,
	],
	derivations: [breedsOf, codesOf],
});

/** A form with one choice bound to `source`, and the field its list follows. */
const boundForm = ($type: string, source: string, multiple?: true) =>
	engine.validateForm({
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
					},
					{ $type: 'submit', id: 'send', name: 'send', label: 'Send' },
				],
			},
		],
	});

afterEach(() => {
	document.body.replaceChildren();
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
	radio: () => screen.queryAllByRole('radio', { checked: true }).map((radio) => radio.getAttribute('value')),
	select: () => screen.queryAllByRole('option', { selected: true }).map((option) => option.textContent),
	combobox: () => [screen.getByRole<HTMLInputElement>('combobox', { name: 'Breed' }).value].filter(Boolean),
	'checkbox-group': () => screen.queryAllByRole('checkbox', { checked: true }).map((box) => box.id),
};

test.each([
	['radio', 1],
	['select', 1],
	['combobox', 1],
	['checkbox-group', [1]],
] as const)(
	'the registry %s shows nothing chosen for a value its next list spells with another type',
	async ($type, chosen) => {
		let values: unknown;
		render(
			<FormRenderer
				engine={engine}
				config={boundForm($type, 'codes-of')}
				defaultValues={{ animal: 'dog', breed: chosen }}
				onSubmit={(sent) => {
					values = sent;
				}}
			/>,
		);
		await expect.poll(chosenIn[$type]).toHaveLength(1);

		await typeAnimal('cat');

		await expect.poll(chosenIn[$type]).toEqual([]);
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(values).toBeUndefined();
		await typeAnimal('dog');
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));
		await expect.poll(() => values).toEqual({ animal: 'dog', breed: chosen });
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

		if ($type === 'checkbox-group') await userEvent.click(screen.getByRole('checkbox', { name: 'Siamese' }));
		else {
			if ($type === 'combobox') await userEvent.click(screen.getByRole('combobox', { name: 'Breed' }));
			await userEvent.click(await screen.findByRole('option', { name: 'Siamese' }));
			await userEvent.keyboard('{Escape}');
		}
		await userEvent.click(screen.getByRole('button', { name: 'Send' }));

		await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ animal: 'cat', breed: ['siamese'] });
	},
);
