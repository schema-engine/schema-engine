import { describe, expectTypeOf, test } from 'vitest';
import {
	CheckboxGroupElementContract,
	ComboboxElementContract,
	FieldSetContract,
	RadioElementContract,
	SelectElementContract,
	SelectFieldConfigSchema,
	type InputContract,
	type SelectOption,
} from '@/default-elements';
import type { FormAuthoringInput } from '@/builder/form-authoring';
import { createFormEngine } from '@/engine/create-form-engine';
import type { FormEngine } from '@/engine/form-engine';
import type { DeepReadonly } from '@/lib/deep-readonly';
import type { NormalizedFormConfig } from '@/lib/normalized-form-config';
import type { InputRegistration } from '@/types';
import { insuredSum } from '../derivations/fixtures';

const render = () => null;
const elements = [
	{ ...SelectElementContract, render },
	{ ...RadioElementContract, render },
	{ ...CheckboxGroupElementContract, render },
	{ ...ComboboxElementContract, render },
	{ ...FieldSetContract, render },
] as const;

const plain = createFormEngine({ elements });
const deriving = createFormEngine({ elements, derivations: [insuredSum] });

/** What `options` of a choice element is in 0.9.1: the list, and nothing else. */
type Options = DeepReadonly<SelectOption[]>;
type Reference = { readonly $from: string; readonly path?: string };

const options = [{ value: 'a', label: 'A' }];
const form = <const T extends unknown[]>(fields: T) => ({
	id: 'f',
	steps: [{ id: 's', title: 'S', elements: fields }],
});

type Elements<TConfig extends { readonly steps: ReadonlyArray<{ readonly elements: readonly unknown[] }> }> =
	TConfig['steps'][number]['elements'][number];
type OptionsOf<TElement, TType extends string> =
	Extract<TElement, { readonly $type: TType }> extends {
		readonly options: infer TOptions;
	}
		? TOptions
		: never;

const literal = form([
	{ $type: 'select', name: 'a', label: 'A', options },
	{ $type: 'radio', name: 'b', label: 'B', options },
	{ $type: 'checkbox-group', name: 'c', label: 'C', options },
	{ $type: 'combobox', name: 'd', label: 'D', options },
]);

describe('a form of an engine with no derivation', () => {
	test('holds a required list in every choice element, as before bindings', () => {
		const config = plain.defineForm(literal);
		type Element = Elements<typeof config>;
		expectTypeOf<OptionsOf<Element, 'select'>>().toEqualTypeOf<Options>();
		expectTypeOf<OptionsOf<Element, 'radio'>>().toEqualTypeOf<Options>();
		expectTypeOf<OptionsOf<Element, 'checkbox-group'>>().toEqualTypeOf<Options>();
		expectTypeOf<OptionsOf<Element, 'combobox'>>().toEqualTypeOf<Options>();
	});

	test('does too when it is validated from JSON', () => {
		const json: unknown = literal;
		type Element = Elements<ReturnType<typeof plain.validateForm>>;
		expectTypeOf(plain.validateForm(json).steps[0]!.elements[0]!).toEqualTypeOf<Element>();
		expectTypeOf<OptionsOf<Element, 'select'>>().toEqualTypeOf<Options>();
		expectTypeOf<OptionsOf<Element, 'radio'>>().toEqualTypeOf<Options>();
		expectTypeOf<OptionsOf<ReturnType<typeof plain.validateElement>, 'select'>>().toEqualTypeOf<Options>();
	});

	test('stays so through extend', () => {
		const config = plain.extend({}).defineForm(literal);
		expectTypeOf<OptionsOf<Elements<typeof config>, 'select'>>().toEqualTypeOf<Options>();
	});
});

describe('a form of an engine with derivations', () => {
	test('that binds nothing types as one of an engine with none', () => {
		const config = deriving.defineForm(literal);
		type Element = Elements<typeof config>;
		expectTypeOf<OptionsOf<Element, 'select'>>().toEqualTypeOf<Options>();
		expectTypeOf<OptionsOf<Element, 'radio'>>().toEqualTypeOf<Options>();
		expectTypeOf<OptionsOf<Element, 'checkbox-group'>>().toEqualTypeOf<Options>();
		expectTypeOf<OptionsOf<Element, 'combobox'>>().toEqualTypeOf<Options>();
	});

	test('that binds only a default value holds lists', () => {
		const config = deriving.defineForm({
			...form([{ $type: 'select', name: 'a', label: 'A', options, defaultValue: { $from: 'sum' } }]),
			derivations: [{ $type: 'insured-sum', id: 'sum', inputs: {} }],
		});
		expectTypeOf<OptionsOf<Elements<typeof config>, 'select'>>().toEqualTypeOf<Options>();
	});

	test('takes a reference where it writes one, and nowhere else', () => {
		const config = deriving.defineForm(
			form([
				{ $type: 'select', name: 'a', label: 'A', options: { $from: 'list' } },
				{ $type: 'radio', name: 'b', label: 'B', options },
			]),
		);
		type Element = Elements<typeof config>;
		expectTypeOf<OptionsOf<Element, 'select'>>().toEqualTypeOf<Options | Reference>();
		expectTypeOf<OptionsOf<Element, 'radio'>>().toEqualTypeOf<Options>();
		expectTypeOf<OptionsOf<Element, 'combobox'>>().toEqualTypeOf<Options>();
	});

	test('sees a reference written inside a container', () => {
		const config = deriving.defineForm(
			form([
				{
					$type: 'fieldSet',
					name: 'set',
					elements: [{ $type: 'radio', name: 'b', label: 'B', options: { $from: 'list', path: 'all' } }],
				},
			]),
		);
		type Element = Elements<typeof config>;
		expectTypeOf<OptionsOf<Element, 'radio'>>().toEqualTypeOf<Options | Reference>();
		expectTypeOf<OptionsOf<Element, 'select'>>().toEqualTypeOf<Options>();
	});

	test('that is not a literal may bind any bindable key', () => {
		type Input = Parameters<typeof deriving.defineForm>[0];
		const config = deriving.defineForm({} as Input);
		type Element = Elements<typeof config>;
		expectTypeOf<OptionsOf<Element, 'select'>>().toEqualTypeOf<Options | Reference>();
		expectTypeOf<OptionsOf<Element, 'radio'>>().toEqualTypeOf<Options | Reference>();
	});

	test('may bind any bindable key when it is validated from JSON', () => {
		type Element = Elements<ReturnType<typeof deriving.validateForm>>;
		expectTypeOf<OptionsOf<Element, 'select'>>().toEqualTypeOf<Options | Reference>();
	});

	test('is a form of the engine, so a renderer takes it with the engine', () => {
		type Maps = typeof deriving extends FormEngine<any, any, any, infer TOutputs, any> ? TOutputs : never;
		type Taken = NormalizedFormConfig<Maps['elements'], Maps['recipes'], Maps['actions']>;
		expectTypeOf(deriving.defineForm(literal)).toExtend<Taken>();
		expectTypeOf(
			deriving.defineForm(form([{ $type: 'select', name: 'a', label: 'A', options: { $from: 'list' } }])),
		).toExtend<Taken>();
	});

	test('is what an engine extended with derivations makes', () => {
		const extended = plain.extend({ derivations: [insuredSum] });
		type Element = Elements<ReturnType<typeof extended.validateForm>>;
		expectTypeOf<OptionsOf<Element, 'select'>>().toEqualTypeOf<Options | Reference>();
		const config = extended.defineForm(literal);
		expectTypeOf<OptionsOf<Elements<typeof config>, 'select'>>().toEqualTypeOf<Options>();
		const again = deriving.extend({});
		type Again = Elements<ReturnType<typeof again.validateForm>>;
		expectTypeOf<OptionsOf<Again, 'select'>>().toEqualTypeOf<Options | Reference>();
	});
});

describe('the types of a built-in choice written out', () => {
	test('take its contract', () => {
		expectTypeOf(SelectElementContract).toExtend<InputContract<'select', typeof SelectFieldConfigSchema>>();
	});

	test('take a registration made by spreading it', () => {
		const registration: InputRegistration<'select', typeof SelectFieldConfigSchema> = {
			...SelectElementContract,
			render: (props) => props.options.length,
		};
		expectTypeOf(registration.render).parameter(0).not.toHaveProperty('derived');
	});
});

describe('an authoring config typed by hand', () => {
	test('of an engine with no derivation has no reference in it', () => {
		type Input = Parameters<typeof plain.defineForm>[0];
		type Element = Input['steps'][number]['elements'][number];
		expectTypeOf<Extract<Element, { $type: 'select' }>['options']>().toEqualTypeOf<SelectOption[]>();
		expectTypeOf<Extract<Element, { $type: 'radio' }>['options']>().toEqualTypeOf<SelectOption[]>();
		expectTypeOf<Extract<Element, { $type: 'checkbox-group' }>['options']>().toEqualTypeOf<SelectOption[]>();
		expectTypeOf<Extract<Element, { $type: 'combobox' }>['options']>().toEqualTypeOf<SelectOption[]>();
		// @ts-expect-error an engine with no derivation refuses a reference
		plain.defineForm(form([{ $type: 'select', name: 'a', label: 'A', options: { $from: 'list' } }]));
	});

	test('of an engine extended with derivations accepts one for the elements it had', () => {
		plain
			.extend({ derivations: [insuredSum] })
			.defineForm(form([{ $type: 'select', name: 'a', label: 'A', options: { $from: 'list' } }]));
	});

	test('of an engine accepts a reference at a bindable key', () => {
		type Input = Parameters<typeof deriving.defineForm>[0];
		expectTypeOf<{
			id: string;
			steps: Array<{
				id: string;
				title: string;
				elements: Array<{ $type: 'select'; name: string; options: { $from: string } }>;
			}>;
		}>().toExtend<Input>();
		expectTypeOf<Input>().toExtend<FormAuthoringInput<any, any, any, any>>();
	});
});

/** A registration typed by hand, which says nothing of what its element binds. */
const annotatedSelect: InputRegistration<'select', typeof SelectFieldConfigSchema> = {
	...SelectElementContract,
	render,
};

describe('a registration typed by hand', () => {
	const annotated = createFormEngine({ elements: [annotatedSelect] });
	const annotatedDeriving = createFormEngine({ elements: [annotatedSelect], derivations: [insuredSum] });

	test('is authored with a list on an engine with no derivation', () => {
		type Element = Parameters<typeof annotated.defineForm>[0]['steps'][number]['elements'][number];
		expectTypeOf<Element['options']>().toEqualTypeOf<SelectOption[]>();
		expectTypeOf<OptionsOf<ReturnType<typeof annotated.validateElement>, 'select'>>().toEqualTypeOf<Options>();
	});

	test('may bind any key its schema can take on an engine with derivations', () => {
		type Element = Elements<ReturnType<typeof annotatedDeriving.validateForm>>;
		expectTypeOf<OptionsOf<Element, 'select'>>().toEqualTypeOf<Options | Reference>();
		const config = annotatedDeriving.defineForm(
			form([{ $type: 'select', name: 'a', label: 'A', options: { $from: 'list' } }]),
		);
		expectTypeOf<OptionsOf<Elements<typeof config>, 'select'>>().toEqualTypeOf<Options | Reference>();
	});
});

describe('an element whose type hides its options', () => {
	const bound = { $type: 'select', id: 'a', name: 'a', label: 'A', options: { $from: 'list' } } as const;
	const hidden: { readonly $type: 'select'; readonly id: string; readonly name: string; readonly label: string } =
		bound;

	test('is refused, so no form types a list it does not hold', () => {
		// @ts-expect-error the element declares no options
		plain.defineForm(form([hidden]));
		// @ts-expect-error the element declares no options
		deriving.defineForm(form([hidden]));
	});
});
