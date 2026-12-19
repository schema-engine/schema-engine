import { expectTypeOf } from 'vitest';
import * as z from 'zod/mini';
import { defineDerivation, createFormEngine } from '@schema-engine/forms';
import type { SelectOption } from '@schema-engine/forms/default-elements';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRegistrations } from '@/registrations';

const listed = defineDerivation({
	$type: 'listed',
	metadata: { name: 'Listed' },
	schema: z.strictObject({}),
	input: z.strictObject({}),
	output: z.array(z.strictObject({ value: z.string(), label: z.string() })),
	derive: () => [],
});

const plain = createFormEngine({ elements: schemaFormRegistrations });
const deriving = createFormEngine({ elements: schemaFormRegistrations, derivations: [listed] });

const options = [{ value: 'a', label: 'A' }];
const literal = {
	id: 'f',
	steps: [{ id: 's', title: 'S', elements: [{ $type: 'select' as const, name: 'a', options }] }],
};

for (const config of [plain.defineForm(literal), deriving.defineForm(literal)]) {
	const element = config.steps[0]!.elements[0]!;
	if (element.$type === 'select') expectTypeOf(element.options).toExtend<readonly SelectOption[]>();
	FormRenderer({ config });
}

const bound = deriving.defineForm({
	id: 'f',
	derivations: [{ $type: 'listed', id: 'list', inputs: {} }],
	steps: [{ id: 's', title: 'S', elements: [{ $type: 'select', name: 'a', options: { $from: 'list' } }] }],
});
FormRenderer({ engine: deriving, config: bound });
FormRenderer({ engine: deriving, config: plain.defineForm(literal) });
const element = bound.steps[0]!.elements[0]!;
// @ts-expect-error a bound list is a reference until the renderer resolves it
if (element.$type === 'select') element.options.map((option) => option);
