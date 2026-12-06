import { expectTypeOf, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { defaultElementContracts } from '@/default-elements';
import type { ElementConfig } from '@/schemas/field-config';
import type { NormalizedElementConfig } from '@/lib/normalized-form-config';

const engine = createFormEngine({
	elements: defaultElementContracts.all().map((contract) => ({ ...contract, render: () => null })),
});

const form = <T>(elements: T) => ({ id: 'f', steps: [{ id: 's', title: 'S', elements }] });

test('a static element takes no name, and an input still needs one', () => {
	const config = engine.defineForm(
		form([
			{ $type: 'submission-alert' },
			{ $type: 'submit', label: 'Send' },
			{ $type: 'submit', name: 'intent' },
			{ $type: 'input', name: 'city' },
		]),
	);
	// @ts-expect-error an input needs a name
	engine.defineForm(form([{ $type: 'input' }]));
	// @ts-expect-error a container needs a name
	engine.defineForm(form([{ $type: 'fieldSet', elements: [{ $type: 'input', name: 'city' }] }]));

	type Element = (typeof config)['steps'][number]['elements'][number];
	expectTypeOf<Extract<Element, { $type: 'submit' }>['name']>().toEqualTypeOf<string | undefined>();
	expectTypeOf<Extract<Element, { $type: 'input' }>['name']>().toEqualTypeOf<string>();
});

test('an element read without an engine may have no name', () => {
	expectTypeOf<ElementConfig['name']>().toEqualTypeOf<string | undefined>();
	expectTypeOf<NormalizedElementConfig['name']>().toEqualTypeOf<string | undefined>();
});
