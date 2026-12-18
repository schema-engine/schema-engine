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
	derive: ({ inputs }) => (inputs.animal === 'dog' ? [{ value: 1, label: 'One' }] : [{ value: '1', label: 'Uno' }]),
});

const engine = createFormEngine({
	elements: [
		InputElementRegistration,
		SubmitButtonElementRegistration,
		defineInput({ ...RadioElementContract, render: FormRadio }),
		defineInput({ ...SelectElementContract, render: FormSelect }),
		defineInput({ ...ComboboxElementContract, render: FormCombobox }),
		defineInput({ ...CheckboxGroupElementContract, render: FormCheckboxGroup }),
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

/** How many choices the control shows as chosen. */
const chosenIn = {
	radio: () => screen.queryAllByRole('radio', { checked: true }).length,
	select: () => screen.queryAllByRole('button', { name: /One|Uno/ }).length,
	combobox: () => (screen.getByRole<HTMLInputElement>('combobox', { name: 'Breed' }).value === '' ? 0 : 1),
	'checkbox-group': () => screen.queryAllByRole('checkbox', { checked: true }).length,
};

test.each([
	['radio', 1],
	['select', 1],
	['combobox', 1],
	['checkbox-group', [1]],
] as const)(
	'the aria %s shows nothing chosen for a value its next list spells with another type',
	async ($type, chosen) => {
		const onSubmit = vi.fn();
		render(
			<FormRenderer
				engine={engine}
				config={boundForm($type, 'codes-of')}
				defaultValues={{ animal: 'dog', breed: chosen }}
				onSubmit={onSubmit}
			/>,
		);
		await expect.poll(chosenIn[$type]).toBe(1);

		await typeAnimal('cat');

		await expect.poll(chosenIn[$type]).toBe(0);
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
