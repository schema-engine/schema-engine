/**
 * What an app that publishes declarations of its own exports from the package: engines, forms and elements whose types
 * are inferred. `scripts/check-dist-types.ts` compiles it with `declaration` on, so a type the package's entry does not
 * export, which such an app could not name, is an error. Run via: pnpm check:dist-types, after `build:lib`.
 */
import { createFormEngine, defineDerivation } from '@schema-engine/forms';
import { FieldSetContract, InputElementContract, SelectElementContract } from '@schema-engine/forms/default-elements';
import { generateFormConfigSchema, getSchemaCatalog, withJsonSchema } from '@schema-engine/forms/json-schema';
import * as z from 'zod/mini';

const elements = [
	{ ...SelectElementContract, render: () => null },
	{ ...InputElementContract, render: () => null },
	{ ...FieldSetContract, render: () => null },
] as const;

const listed = defineDerivation({
	$type: 'listed',
	metadata: { name: 'Listed', description: 'A list of options' },
	schema: z.strictObject({}),
	input: z.strictObject({}),
	output: z.array(z.strictObject({ value: z.string(), label: z.string() })),
	derive: () => [],
});

export const plain = createFormEngine({ elements });
export const plainExtended = plain.extend({});
export const plainForm = plain.defineForm({
	id: 'plain',
	steps: [{ id: 'one', title: 'One', elements: [{ $type: 'select', name: 'animal', options: [] }] }],
});
export const plainChecked = plain.validateForm({});
export const plainElement = plain.validateElement({});

export const deriving = createFormEngine({ elements, derivations: [listed] });
export const derivingExtended = deriving.extend({});
export const boundForm = deriving.defineForm({
	id: 'bound',
	derivations: [{ $type: 'listed', id: 'listed', inputs: {} }],
	steps: [{ id: 'one', title: 'One', elements: [{ $type: 'select', name: 'breed', options: { $from: 'listed' } }] }],
});
export const boundElement = boundForm.steps[0]!.elements[0]!;
export const derivingChecked = deriving.validateForm({});
export const derivingElement = deriving.validateElement({});

export function wrapped<const TDerivations extends readonly (typeof listed)[]>(derivations: TDerivations) {
	return createFormEngine({ elements, derivations });
}

export const exportedSchema = generateFormConfigSchema(deriving);
export const exportedCatalog = getSchemaCatalog(plain);
export const submission = withJsonSchema(plain.submissionSchema(plainForm));

// @ts-expect-error the JSON Schema export is a function of `@schema-engine/forms/json-schema`, not a method of the engine
export const methodExport = plain.generateFormConfigSchema();
// @ts-expect-error `withJsonSchema` adds `~standard.jsonSchema` to a submission schema; it has none of its own
export const bareSubmission = plain.submissionSchema(plainForm)['~standard'].jsonSchema;
