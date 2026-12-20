import { SchemaMetadataCatalog } from '@/engine/schema-metadata-catalog';
import { ComponentType } from '@/engine/component-type';
import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { defineFormRecipe, defineRecipeSpec } from '@/recipes';
import { defineInput } from '@/types';
import { RegistryError } from '@schema-engine/registry';
import {
	createValidationContext,
	createZodSchemaFromRules,
	getValidationRulesForElement,
	type AnyValidationRegistration,
	PhoneRuleSchema,
} from '@/schemas/validation';
import { anyValue } from '../lib/any-value';
import { generateJSONSchemaCollection, getSchemaCatalog } from '@/json-schema';

const noteSchema = z.object({
	$type: z.literal('note'),
	id: z.string(),
	name: z.string(),
});

const noteElement = defineInput({
	value: anyValue,
	$type: 'note',
	schema: noteSchema,
	metadata: { name: 'Note', category: 'input' },
	render: () => null,
});

describe('createFormEngine', () => {
	test('creates an empty engine by default', () => {
		const engine = createFormEngine();
		expect(engine.elements.keys()).toEqual([]);
		expect(engine.recipes.keys()).toEqual([]);
		expect(engine.actions.keys()).toEqual([]);
	});

	test('registers elements, recipes, and actions from options', () => {
		const cardRecipe = defineFormRecipe(
			defineRecipeSpec({
				$type: 'card',
				kind: 'single-step',
				metadata: { name: 'Card' },
				slotSchemas: { shell: z.strictObject({}) },
			}),
			{},
		);

		const engine = createFormEngine({
			elements: [noteElement],
			recipes: [cardRecipe],
		});

		expect(engine.elements.has('note')).toBe(true);
		expect(engine.recipes.has('card')).toBe(true);
	});

	test('rejects a hand-written wizard registration without an actions slot', () => {
		const wizard = {
			$type: 'hand-wizard',
			kind: 'wizard',
			slots: ['header'],
			schema: z.strictObject({ $type: z.literal('hand-wizard') }),
			metadata: { name: 'Hand wizard' },
			render: {},
		} as const;

		expect(() => createFormEngine({ recipes: [wizard] })).toThrow(/'hand-wizard'.*actions slot/);
	});

	test('accepts a hand-written wizard registration that declares actions', () => {
		const wizard = {
			$type: 'hand-wizard',
			kind: 'wizard',
			slots: ['actions'],
			schema: z.strictObject({ $type: z.literal('hand-wizard') }),
			metadata: { name: 'Hand wizard' },
			render: {},
		} as const;

		expect(createFormEngine({ recipes: [wizard] }).recipes.has('hand-wizard')).toBe(true);
	});

	test('rejects a hand-written single-step registration with a progress slot', () => {
		const card = {
			$type: 'hand-card',
			kind: 'single-step',
			slots: ['progress'],
			schema: z.strictObject({ $type: z.literal('hand-card') }),
			metadata: { name: 'Hand card' },
			render: {},
		} as const;

		expect(() => createFormEngine({ recipes: [card] })).toThrow(/'hand-card'.*progress slot/);
	});

	test('last registration wins for duplicate $type at runtime', () => {
		const first = defineInput({
			value: anyValue,
			$type: 'note',
			schema: noteSchema,
			metadata: { name: 'First note', category: 'input' },
			render: () => null,
		});
		const second = defineInput({
			value: anyValue,
			$type: 'note',
			schema: noteSchema,
			metadata: { name: 'Second note', category: 'input' },
			render: () => null,
		});

		const engine = createFormEngine({ elements: [first, second] });

		expect(engine.elements.get('note')?.metadata.name).toBe('Second note');
	});

	test('registers element validations on the engine validation registry', () => {
		const phoneElement = defineInput({
			value: anyValue,
			$type: 'phone-input',
			schema: z.object({
				$type: z.literal('phone-input'),
				name: z.string(),
				id: z.optional(z.string()),
			}),
			metadata: { name: 'Phone', category: 'input' },
			render: () => null,
			validations: [
				{
					$type: 'phone',
					schema: PhoneRuleSchema,
					metadata: { name: 'Phone' },
					category: 'string',
					defaultFor: ['phone-input'],
					handler: (rule: { message?: string }) =>
						z.optional(z.string()).check(
							z.refine((value) => value === undefined || value === '' || value.endsWith('complete'), {
								message: rule.message || 'Enter a complete phone number',
							}),
						),
				},
			],
		});

		const engine = createFormEngine({ elements: [phoneElement] });
		const registry = engine.validations;

		expect(registry.has('phone')).toBe(true);
		expect(getValidationRulesForElement({ $type: 'phone-input' }, registry)).toEqual([{ $type: 'phone' }]);
		expect(
			getValidationRulesForElement(
				{
					$type: 'phone-input',
					rules: [{ $type: 'phone', message: 'Use a complete number' }],
				},
				registry,
			),
		).toEqual([{ $type: 'phone', message: 'Use a complete number' }]);

		const schema = createZodSchemaFromRules([{ $type: 'phone' }], createValidationContext(), registry);
		expect(schema.safeParse('+44').success).toBe(false);
		expect(schema.safeParse('+44-complete').success).toBe(true);
	});

	test('does not leak element validations between engines', () => {
		const customValidation = {
			$type: 'custom-leak-test',
			schema: z.looseObject({ $type: z.literal('custom-leak-test') }),
			metadata: { name: 'Leak test' },
			category: 'string',
			defaultFor: ['leak-input'],
			handler: () => z.string(),
		} satisfies AnyValidationRegistration;
		const leakElement = defineInput({
			value: anyValue,
			$type: 'leak-input',
			schema: z.object({ $type: z.literal('leak-input'), name: z.string() }),
			metadata: { name: 'Leak', category: 'input' },
			render: () => null,
			validations: [customValidation],
		});
		const engineA = createFormEngine({ elements: [leakElement] });
		const engineB = createFormEngine({ elements: [] });

		expect(engineA.validations.has('custom-leak-test')).toBe(true);
		expect(engineB.validations.has('custom-leak-test')).toBe(false);
	});
});

const textareaElement = defineInput({
	value: anyValue,
	$type: 'textarea',
	schema: z.object({
		$type: z.literal('textarea'),
		id: z.string(),
		name: z.string(),
	}),
	metadata: { name: 'Textarea', category: 'input' },
	render: () => null,
});

describe('FormEngine.extend', () => {
	test('returns a new engine with merged registrations', () => {
		const base = createFormEngine({ elements: [noteElement] });
		const extended = base.extend({
			elements: [textareaElement],
		});

		expect(base.elements.has('textarea')).toBe(false);
		expect(extended.elements.has('note')).toBe(true);
		expect(extended.elements.has('textarea')).toBe(true);
	});

	test('preserves the layout theme and its stylesheet', () => {
		const base = createFormEngine({
			elements: [noteElement],
			layout: { grid: { breakpoints: { md: '50rem' } } },
		});
		const extended = base.extend({ elements: [textareaElement] });

		expect(extended.getLayout()).toBe(base.getLayout());
		expect(extended.getLayout().grid.breakpoints.md).toBe('50rem');
	});
});

test('extend preserves an explicitly supplied metadata catalog', () => {
	const catalog = new SchemaMetadataCatalog();
	const customSchema = z.object({ tag: z.string() });
	catalog.register(customSchema, {
		id: 'custom:metadata',
		title: 'Custom metadata',
		componentType: ComponentType.Element,
	});
	const engine = createFormEngine({ catalog });
	const before = generateJSONSchemaCollection(engine);
	expect(JSON.stringify(before)).toContain('custom:metadata');
	const extended = engine.extend({ elements: [noteElement] });
	const after = generateJSONSchemaCollection(extended);
	expect(getSchemaCatalog(extended)).not.toBe(catalog);
	expect(after.schemas).toHaveProperty('custom:metadata', before.schemas['custom:metadata']);
	expect(after.schemas).toHaveProperty('element:note');
	expect(catalog.getRegisteredSchemas()).toHaveLength(1);
	expect(extended.elements.has('note')).toBe(true);
});

test('a supplied catalog is copied and gains every registration entry', () => {
	const catalog = new SchemaMetadataCatalog();
	catalog.register(z.object({ tag: z.string() }), {
		id: 'custom:metadata',
		title: 'Custom metadata',
		componentType: ComponentType.Element,
	});
	const engine = createFormEngine({ elements: [noteElement], catalog });
	const extended = createFormEngine({ elements: [noteElement] }).extend({ elements: [textareaElement], catalog });

	expect(Object.keys(generateJSONSchemaCollection(engine).schemas)).toEqual([
		'custom:metadata',
		'element:note',
		'axis:size',
		'axis:surface',
		'validation-rule',
		'grid-item',
		'grid-item-breakpoint',
		'grid-layout',
		'grid-layout-breakpoint',
		'constraint',
	]);
	expect(Object.keys(generateJSONSchemaCollection(extended).schemas)).toEqual([
		'custom:metadata',
		'element:note',
		'element:textarea',
		'axis:size',
		'axis:surface',
		'validation-rule',
		'grid-item',
		'grid-item-breakpoint',
		'grid-layout',
		'grid-layout-breakpoint',
		'constraint',
	]);
	expect(catalog.getRegisteredSchemas()).toHaveLength(1);
});

test('extend replaces the catalog schema for an overridden registration', () => {
	const replacement = defineInput({
		value: anyValue,
		$type: 'note',
		schema: z.object({ $type: z.literal('note'), id: z.string(), name: z.string(), revision: z.number() }),
		metadata: { name: 'Revised note', category: 'input' },
		render: () => null,
	});
	const base = createFormEngine({ elements: [noteElement] });
	const extended = base.extend({ elements: [replacement] });
	const schemas = generateJSONSchemaCollection(extended).schemas as Record<string, Record<string, unknown>>;

	expect(schemas['element:note'].properties).toHaveProperty('revision');
	expect(generateJSONSchemaCollection(base).schemas).toHaveProperty('element:note');
});

test('extend replaces the catalog title and description for an overridden registration', () => {
	const replacement = defineInput({
		value: anyValue,
		$type: 'note',
		schema: noteSchema,
		metadata: { name: 'Revised note', description: 'A dated note', category: 'input' },
		render: () => null,
	});
	const base = createFormEngine({ elements: [noteElement] });
	const extended = base.extend({ elements: [replacement] });

	expect(getSchemaCatalog(extended).get('element:note')).toMatchObject({
		title: 'Revised note',
		description: 'A dated note',
	});
	expect(getSchemaCatalog(base).get('element:note')?.title).toBe('Note');
});

describe('the duplicates option', () => {
	const noteAgain = defineInput({
		value: anyValue,
		$type: 'note',
		schema: noteSchema,
		metadata: { name: 'Note again', category: 'input' },
		render: () => null,
	});
	const recipe = (name: string) =>
		defineFormRecipe(
			defineRecipeSpec({
				$type: 'card',
				kind: 'single-step',
				metadata: { name },
				slotSchemas: { shell: z.strictObject({}) },
			}),
			{},
		);
	const action = (name: string) => ({
		$type: 'ping',
		schema: z.object({ $type: z.literal('ping') }),
		metadata: { name },
		execute: () => undefined,
	});
	const duplicateType = (kind: string, type: string) =>
		expect.objectContaining({ code: 'duplicate-type', message: `${kind} '${type}' is registered twice.` });

	describe('createFormEngine', () => {
		test('error refuses a repeated element type, naming it', () => {
			const build = () => createFormEngine({ elements: [noteElement, noteAgain], duplicates: 'error' });

			expect(build).toThrow(RegistryError);
			expect(build).toThrow(duplicateType('Element', 'note'));
		});

		test('without the option, a custom element replaces the one with its $type', () => {
			const engine = createFormEngine({ elements: [noteElement, noteAgain] });

			expect(engine.elements.get('note')?.metadata.name).toBe('Note again');
			expect(
				createFormEngine({ elements: [noteElement, noteAgain], duplicates: 'override' }).elements.keys(),
			).toEqual(['note']);
		});

		test('error accepts a list without a repeat', () => {
			const engine = createFormEngine({ elements: [noteElement, textareaElement], duplicates: 'error' });

			expect(engine.elements.keys()).toEqual(['note', 'textarea']);
		});

		test('error refuses a repeated recipe type and a repeated action type', () => {
			expect(() => createFormEngine({ recipes: [recipe('One'), recipe('Two')], duplicates: 'error' })).toThrow(
				duplicateType('Recipe', 'card'),
			);
			expect(() => createFormEngine({ actions: [action('One'), action('Two')], duplicates: 'error' })).toThrow(
				duplicateType('Action', 'ping'),
			);
			expect(
				createFormEngine({ recipes: [recipe('One'), recipe('Two')] }).recipes.get('card')?.metadata.name,
			).toBe('Two');
			expect(
				createFormEngine({ actions: [action('One'), action('Two')] }).actions.get('ping')?.metadata.name,
			).toBe('Two');
		});
	});

	describe('FormEngine.extend', () => {
		test('error throws for a new element that repeats a type of the engine, and accepts a new type', () => {
			const base = createFormEngine({ elements: [noteElement] });

			expect(() => base.extend({ elements: [noteAgain], duplicates: 'error' })).toThrow(
				duplicateType('Element', 'note'),
			);
			expect(base.extend({ elements: [textareaElement], duplicates: 'error' }).elements.keys()).toEqual([
				'note',
				'textarea',
			]);
		});

		test('error throws for two new elements that share a type', () => {
			const base = createFormEngine();

			expect(() => base.extend({ elements: [noteElement, noteAgain], duplicates: 'error' })).toThrow(
				duplicateType('Element', 'note'),
			);
		});

		test('error applies to recipes and actions too', () => {
			const base = createFormEngine({ recipes: [recipe('One')], actions: [action('One')] });

			expect(() => base.extend({ recipes: [recipe('Two')], duplicates: 'error' })).toThrow(
				duplicateType('Recipe', 'card'),
			);
			expect(() => base.extend({ actions: [action('Two')], duplicates: 'error' })).toThrow(
				duplicateType('Action', 'ping'),
			);
		});

		test('does not inherit the option: a strict engine extended without it replaces a base type', () => {
			const strict = createFormEngine({ elements: [noteElement], duplicates: 'error' });
			const extended = strict.extend({ elements: [noteAgain] });

			expect(extended.elements.get('note')?.metadata.name).toBe('Note again');
			expect(strict.elements.get('note')?.metadata.name).toBe('Note');
		});

		test('override on extend replaces a base type, as the default does', () => {
			const extended = createFormEngine({ elements: [noteElement] }).extend({
				elements: [noteAgain],
				duplicates: 'override',
			});

			expect(extended.elements.get('note')?.metadata.name).toBe('Note again');
		});

		test('a loose engine extended with error checks the base followed by the new, and the extension is not strict afterwards', () => {
			const loose = createFormEngine({ elements: [noteElement, noteAgain] });
			const strict = loose.extend({ elements: [textareaElement], duplicates: 'error' });

			expect(strict.elements.keys()).toEqual(['note', 'textarea']);
			expect(strict.extend({ elements: [noteElement] }).elements.get('note')?.metadata.name).toBe('Note');
		});
	});
});
