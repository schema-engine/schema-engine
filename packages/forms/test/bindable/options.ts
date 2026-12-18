import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineDerivation } from '@/derivations/define-derivation';
import {
	CheckboxGroupElementContract,
	ComboboxElementContract,
	InputElementContract,
	RadioElementContract,
	SelectElementContract,
} from '@/default-elements';

const OptionSchema = z.strictObject({ value: z.union([z.string(), z.number()]), label: z.string() });

/** The breeds of an animal, as options. */
export const BREEDS = {
	dog: [
		{ value: 'lab', label: 'Labrador' },
		{ value: 'pug', label: 'Pug' },
	],
	cat: [
		{ value: 'siamese', label: 'Siamese' },
		{ value: 'persian', label: 'Persian' },
	],
} as const;

/** Sync: the options of an animal come from a table, so the result is `ready` in the pass that read the animal. */
export const breedsOf = defineDerivation({
	$type: 'breeds-of',
	metadata: { name: 'Breeds of an animal' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(OptionSchema),
	derive: ({ inputs }) => [...BREEDS[inputs.animal]],
});

/** The options of one answer, with a number for a value, to tell a text key from a number. */
export const sizesOf = defineDerivation({
	$type: 'sizes-of',
	metadata: { name: 'Sizes of an animal' },
	schema: z.strictObject({}),
	input: z.strictObject({ animal: z.enum(['dog', 'cat']) }),
	output: z.array(z.strictObject({ value: z.number(), label: z.string() })),
	derive: ({ inputs }) => (inputs.animal === 'dog' ? [{ value: 3, label: 'Large' }] : [{ value: 1, label: 'Small' }]),
});

export const choiceElements = [
	SelectElementContract,
	RadioElementContract,
	CheckboxGroupElementContract,
	ComboboxElementContract,
	InputElementContract,
].map((contract) => ({ ...contract, render: () => null }));

export const choiceEngine = createFormEngine({ elements: choiceElements, derivations: [breedsOf, sizesOf] });

export const animal = {
	$type: 'select',
	name: 'animal',
	label: 'Animal',
	options: [
		{ value: 'dog', label: 'Dog' },
		{ value: 'cat', label: 'Cat' },
	],
};

export const choiceForm = (elements: unknown[], extra: Record<string, unknown> = {}) => ({
	id: 'breeds',
	derivations: [
		{ $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } },
		{ $type: 'sizes-of', id: 'sizes', inputs: { animal: 'animal' } },
	],
	steps: [{ id: 'pet', title: 'Pet', elements: [animal, ...elements] }],
	...extra,
});
