import * as z from 'zod/mini';
import { defineDerivation } from '@schema-engine/forms';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';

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

/** The engine of the orphan fixture: the Radiant registrations and the derivation its choices are bound to. */
export const createOrphanEngine = () =>
	createRadiantFormEngine({ elements: schemaFormRegistrations, derivations: [breedsOf] });

/**
 * A form whose choices are bound to the breeds of the animal and hold a breed that animal has none of: what a form shows
 * after the animal changed. The server prints each choice with nothing selected, and the form keeps the value.
 */
export const orphanSsrConfig = {
	id: 'orphan-ssr',
	derivations: [{ $type: 'breeds-of', id: 'breeds', inputs: { animal: 'animal' } }],
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'input', id: 'animal', name: 'animal', label: 'Animal', defaultValue: 'cat' },
				{
					$type: 'select',
					id: 'one',
					name: 'one',
					label: 'One',
					options: { $from: 'breeds' },
					defaultValue: 'lab',
				},
				{
					$type: 'combobox',
					id: 'two',
					name: 'two',
					label: 'Two',
					options: { $from: 'breeds' },
					defaultValue: 'lab',
				},
				{
					$type: 'radio',
					id: 'three',
					name: 'three',
					label: 'Three',
					options: { $from: 'breeds' },
					defaultValue: 'lab',
				},
			],
		},
	],
};
