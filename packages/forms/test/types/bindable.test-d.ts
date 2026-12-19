import { describe, expectTypeOf, test } from 'vitest';
import * as z from 'zod/mini';
import {
	optionList,
	optionValue,
	SelectElementContract,
	SelectOptionSchema,
	type SelectOption,
} from '@/default-elements';
import { createFormEngine } from '@/engine/create-form-engine';
import { BaseStaticSchema } from '@/schemas/base-field';
import { defineInput, defineStatic, type StaticRegistration } from '@/types';
import type { DerivedResult } from '@/derivations/types';
import { chart, figure } from '../bindable/elements';
import { documentElements } from '../derivations/document-engine';
import { insuredSum, projection } from '../derivations/fixtures';

const engine = createFormEngine({
	elements: [...documentElements, chart, figure],
	derivations: [insuredSum, projection],
});
const form = <T>(elements: T) => ({ id: 'f', steps: [{ id: 's', title: 'S', elements }] });

describe('the authored shape of a form with bound elements', () => {
	test('a reference is accepted where a bindable key takes a literal, and a literal still is', () => {
		const config = engine.defineForm(
			form([
				{ $type: 'chart', data: { $from: 'projection', path: 'series' } },
				{ $type: 'chart', data: [{ year: 1, capital: 2 }] },
				{ $type: 'figure', label: 'Sum', value: { $from: 'insured-sum' } },
				{ $type: 'figure', label: 'Sum', value: 3 },
			]),
		);
		type Element = (typeof config)['steps'][number]['elements'][number];
		expectTypeOf<Extract<Element, { $type: 'figure' }>['value']>().toEqualTypeOf<
			number | { readonly $from: string; readonly path?: string }
		>();
	});

	test('a reference at a key that is not bindable is a type error', () => {
		// @ts-expect-error `emptyText` is not listed in bindable
		engine.defineForm(form([{ $type: 'chart', emptyText: { $from: 'projection' } }]));
		// @ts-expect-error `label` is not listed in bindable
		engine.defineForm(form([{ $type: 'figure', label: { $from: 'projection' } }]));
	});
});

describe('a registration that lists no bindable key', () => {
	const schema = z.extend(BaseStaticSchema, { $type: z.literal('test'), text: z.optional(z.string()) });

	test('keeps the render signature it always had, with no derived', () => {
		type Registration = StaticRegistration<'test', typeof schema>;
		expectTypeOf<Parameters<Registration['render']>[0]>().not.toHaveProperty('derived');
		const registration = {} as Registration;
		registration.render({ $type: 'test', text: 'x' });
	});

	test('is authored as before', () => {
		const note = defineStatic({
			$type: 'test',
			metadata: { name: 'Note', category: 'content' },
			schema,
			render: () => null,
		});
		const own = createFormEngine({ elements: [note] });
		// @ts-expect-error nothing is bindable here
		own.defineForm(form([{ $type: 'test', text: { $from: 'x' } }]));
	});
});

describe('a key an element lists as bindable', () => {
	test('renders no derived result when the schema requires it, or does not declare it', () => {
		defineStatic({
			$type: 'required',
			metadata: { name: 'Required', category: 'content' },
			schema: z.extend(BaseStaticSchema, { $type: z.literal('required'), text: z.string() }),
			bindable: ['text', 'colour'],
			render: (props) => {
				expectTypeOf(props).not.toHaveProperty('derived');
				return null;
			},
		});
		defineInput({
			$type: 'mixed',
			metadata: { name: 'Mixed', category: 'input' },
			schema: z.extend(BaseStaticSchema, {
				$type: z.literal('mixed'),
				name: z.string(),
				text: z.string(),
				hint: z.optional(z.string()),
			}),
			value: () => z.string(),
			bindable: ['text', 'hint'],
			render: (props) => {
				expectTypeOf<keyof typeof props.derived>().toEqualTypeOf<'hint'>();
				return null;
			},
		});
	});

	test('accepts a contract spread with a schema that requires the key, or lacks it', () => {
		const required = defineInput({
			...SelectElementContract,
			schema: z.extend(SelectElementContract.schema, { options: z.array(SelectOptionSchema) }),
			render: (props) => {
				expectTypeOf(props).not.toHaveProperty('derived');
				return null;
			},
		});
		const lacking = defineInput({
			...SelectElementContract,
			schema: z.omit(SelectElementContract.schema, { options: true }),
			value: () => z.string(),
			derivedRules: undefined,
			render: (props) => {
				expectTypeOf(props).not.toHaveProperty('derived');
				return null;
			},
		});
		const strict = createFormEngine({ elements: [required] });
		// @ts-expect-error `options` is not bindable by this schema
		strict.defineForm(form([{ $type: 'select', name: 'plan', options: { $from: 'x' } }]));
		createFormEngine({ elements: [lacking] });
	});

	test('may be defaulted or optional', () => {
		expectTypeOf<Parameters<typeof figure.render>[0]['derived']>().toEqualTypeOf<{
			readonly value?: DerivedResult;
		}>();
	});
});

describe('the callbacks of an input with bindable keys', () => {
	const schema = z.extend(BaseStaticSchema, {
		$type: z.literal('picker'),
		name: z.string(),
		choices: z._default(z.array(z.string()), []),
	});

	test('read a defaulted key as the schema declares it, as those of an input that binds nothing do', () => {
		defineInput({
			$type: 'picker',
			metadata: { name: 'Picker', category: 'input' },
			schema,
			bindable: ['choices'],
			value: (config) => {
				expectTypeOf(config.choices).toEqualTypeOf<string[]>();
				return z.string();
			},
			derivedRules: (config) => {
				expectTypeOf(config.choices).toEqualTypeOf<string[]>();
				return [];
			},
			render: () => null,
		});
	});

	test('may declare a bindable key as possibly undefined, which is how a view with no result reads it', () => {
		defineInput({
			$type: 'picker',
			metadata: { name: 'Picker', category: 'input' },
			schema,
			bindable: ['choices'],
			value: (config: { readonly choices: string[] | undefined }) =>
				config.choices ? z.literal(config.choices) : z.string(),
			render: () => null,
		});
	});

	test('of a built-in choice contract give an override its options as a list', () => {
		defineInput({
			...SelectElementContract,
			value: (config) => {
				expectTypeOf(config.options).toEqualTypeOf<SelectOption[]>();
				return optionValue(config.options);
			},
			render: () => null,
		});
	});
});

describe('the value of a choice', () => {
	const known: SelectOption[] = [{ value: 'a', label: 'A' }];

	test('of a known list is typed by its options, as in the releases before a list could be unknown', () => {
		expectTypeOf(optionValue(known)).toEqualTypeOf<z.ZodMiniLiteral<string | number>>();
		expectTypeOf(optionValue(known).def.values).toEqualTypeOf<Array<string | number>>();
		expectTypeOf(optionList(known)).toEqualTypeOf<z.ZodMiniArray<z.ZodMiniLiteral<string | number>>>();
		expectTypeOf(optionList(known).def.element.def.values).toEqualTypeOf<Array<string | number>>();
	});

	test('is what ReturnType and Parameters read from the functions, the known list', () => {
		expectTypeOf<ReturnType<typeof optionValue>>().toEqualTypeOf<z.ZodMiniLiteral<string | number>>();
		expectTypeOf<ReturnType<typeof optionValue>['def']['values']>().toEqualTypeOf<Array<string | number>>();
		expectTypeOf<ReturnType<typeof optionList>>().toEqualTypeOf<
			z.ZodMiniArray<z.ZodMiniLiteral<string | number>>
		>();
		expectTypeOf<ReturnType<typeof optionList>['def']['element']['def']['values']>().toEqualTypeOf<
			Array<string | number>
		>();
		expectTypeOf<undefined>().not.toExtend<Parameters<typeof optionValue>[0]>();
		expectTypeOf<undefined>().not.toExtend<Parameters<typeof optionList>[0]>();
	});

	test('of a list that may be unknown is typed by the type of a value alone', () => {
		const maybe = known as SelectOption[] | undefined;
		expectTypeOf(optionValue(maybe)).toEqualTypeOf<z.ZodMiniType<string | number>>();
		expectTypeOf(optionList(maybe)).toEqualTypeOf<z.ZodMiniArray<z.ZodMiniType<string | number>>>();
	});
});
