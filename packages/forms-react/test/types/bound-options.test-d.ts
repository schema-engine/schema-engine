import { expectTypeOf } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine, defineDerivation } from '@schema-engine/forms';
import type { SelectOption } from '@schema-engine/forms/default-elements';
import { SelectElementRegistration } from '@/components/schema-engine/forms/inputs/form-select.registration';
import { FormRenderer } from '@/components/internals/form-renderer';

const listed = defineDerivation({
	$type: 'listed',
	metadata: { name: 'Listed' },
	schema: z.strictObject({}),
	input: z.strictObject({}),
	output: z.array(z.strictObject({ value: z.string(), label: z.string() })),
	derive: () => [],
});

const plain = createFormEngine({ elements: [SelectElementRegistration] });
const deriving = createFormEngine({ elements: [SelectElementRegistration], derivations: [listed] });

const options = [{ value: 'a', label: 'A' }];
const literal = {
	id: 'f',
	steps: [{ id: 's', title: 'S', elements: [{ $type: 'select' as const, name: 'a', options }] }],
};

for (const config of [plain.defineForm(literal), deriving.defineForm(literal)]) {
	expectTypeOf(config.steps[0]!.elements[0]!.options).toExtend<readonly SelectOption[]>();
	FormRenderer({ config });
}

const bound = deriving.defineForm({
	id: 'f',
	derivations: [{ $type: 'listed', id: 'list', inputs: {} }],
	steps: [{ id: 's', title: 'S', elements: [{ $type: 'select', name: 'a', options: { $from: 'list' } }] }],
});
FormRenderer({ engine: deriving, config: bound });
FormRenderer({ engine: deriving, config: deriving.defineForm(literal) });
FormRenderer({ engine: plain, config: plain.defineForm(literal) });
// @ts-expect-error a bound list is a reference until the renderer resolves it
bound.steps[0]!.elements[0]!.options.map((option) => option);
