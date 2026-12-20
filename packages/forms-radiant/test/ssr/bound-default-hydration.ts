import * as z from 'zod/mini';
import { defineDerivation, createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/registrations';

const yearsLeft = defineDerivation({
	$type: 'years-left',
	metadata: { name: 'Years left' },
	schema: z.strictObject({}),
	input: z.strictObject({ age: z.number() }),
	output: z.number(),
	derive: ({ inputs }) => 65 - inputs.age,
});

/** The engine of the bound default fixture, which the server renders and the client binds again. */
export const createBoundDefaultEngine = () =>
	createFormEngine({ elements: schemaFormRegistrations, derivations: [yearsLeft] });

/** The document of the fixture: an age that starts at 40, and the years left, prefilled from it. */
export const boundDefaultDocument = () => ({
	id: 'bound-default-hydration',
	derivations: [{ $type: 'years-left', id: 'years', inputs: { age: 'age' } }],
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{ $type: 'number', id: 'age', name: 'age', label: 'Age', defaultValue: 40 },
				{ $type: 'number', id: 'years', name: 'years', label: 'Years left', defaultValue: { $from: 'years' } },
			],
		},
	],
});
