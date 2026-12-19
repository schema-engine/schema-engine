import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { BaseFieldSchema, ConstraintLogicSchema, StepConstraintSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';
import { generateFormConfigSchema } from '@/json-schema';

const plan = { field: 'plan', operator: 'equals', value: 'team' } as const;

describe('a constraint is discriminated by $type', () => {
	test('accepts every behaviour as the $type of a field constraint', () => {
		for (const $type of ['show', 'hide', 'enable', 'disable', 'require']) {
			expect(z.safeParse(ConstraintLogicSchema, { ...plan, $type }).success).toBe(true);
		}
	});

	test('rejects a field constraint written with `action`, at the `$type` key', () => {
		const result = z.safeParse(ConstraintLogicSchema, { ...plan, action: 'show' });

		expect(result.success).toBe(false);
		expect(!result.success && result.error.issues).toMatchObject([
			{ path: ['$type'] },
			{ path: [], code: 'unrecognized_keys', keys: ['action'] },
		]);
	});

	test('accepts show and hide as the $type of a step constraint, and refuses the rest', () => {
		expect(z.safeParse(StepConstraintSchema, { ...plan, $type: 'show' }).success).toBe(true);
		expect(z.safeParse(StepConstraintSchema, { ...plan, $type: 'hide' }).success).toBe(true);
		expect(z.safeParse(StepConstraintSchema, { ...plan, $type: 'require' }).success).toBe(false);
	});

	test('rejects a step constraint written with `action`, at the `$type` key', () => {
		const result = z.safeParse(StepConstraintSchema, { ...plan, action: 'hide' });

		expect(result.success).toBe(false);
		expect(!result.success && result.error.issues).toMatchObject([
			{ path: ['$type'] },
			{ path: [], code: 'unrecognized_keys', keys: ['action'] },
		]);
	});
});

describe('the JSON Schema export of a constraint', () => {
	const field = defineInput({
		value: anyValue,
		$type: 'field',
		schema: z.extend(BaseFieldSchema, { $type: z.literal('field') }),
		metadata: { name: 'Field', category: 'input' },
		render: () => null,
	});

	type JsonSchema = {
		properties?: Record<string, { enum?: string[]; const?: string; type?: unknown; items?: unknown }>;
		required?: string[];
	};

	const branches = () => {
		const { $defs } = generateFormConfigSchema(createFormEngine({ elements: [field] })) as unknown as {
			$defs: {
				'element:field': { properties: { constraints: { items: unknown } } };
				constraint: { oneOf: JsonSchema[] };
			};
		};
		expect($defs['element:field'].properties.constraints.items).toEqual({ $ref: '#/$defs/constraint' });
		return $defs.constraint.oneOf;
	};

	test('names the behaviour `$type` and has no `action`', () => {
		expect(branches()).not.toHaveLength(0);
		for (const constraint of branches()) {
			expect(constraint.properties?.$type?.enum).toEqual(['show', 'hide', 'enable', 'disable', 'require']);
			expect(constraint.properties).not.toHaveProperty('action');
			expect(constraint.required).toContain('$type');
		}
	});

	const valueOf = (operator: string) =>
		branches().find(
			({ properties }) =>
				properties?.operator?.const === operator || properties?.operator?.enum?.includes(operator),
		)?.properties?.value;

	test('takes a list for the list operators and one value for contains', () => {
		const item = { type: ['string', 'number', 'boolean'] };

		for (const operator of ['in', 'not_in', 'contains_any', 'contains_all']) {
			expect(valueOf(operator)).toEqual({ type: 'array', items: item });
		}
		expect(valueOf('contains')).toEqual(item);
		expect(valueOf('not_contains')).toEqual(item);
		expect(valueOf('equals')).toEqual({ anyOf: [item, { type: 'null' }, { type: 'array', items: item }] });
		expect(valueOf('greater_than')).toEqual({ type: ['number', 'string'] });
	});

	test('lists the four comparisons in one branch that takes a number or numeric text', () => {
		const comparison = branches().find(({ properties }) => properties?.operator?.enum?.includes('greater_than'));

		expect(comparison?.properties?.operator?.enum).toEqual([
			'greater_than',
			'less_than',
			'greater_than_or_equal',
			'less_than_or_equal',
		]);
		expect(valueOf('greater_than_or_equal')).toEqual({ type: ['number', 'string'] });
		expect(valueOf('less_than_or_equal')).toEqual({ type: ['number', 'string'] });
	});

	test('describes how the source field resolves, the $. root anchor included', () => {
		for (const constraint of branches()) {
			const source = constraint.properties?.field as { description?: string } | undefined;
			expect(source?.description).toContain("'$.'");
		}
	});

	test('does not require a value for the empty checks', () => {
		const empty = branches().find(({ properties }) => properties?.operator?.enum?.includes('is_empty'));

		expect(empty?.required).not.toContain('value');
	});
});
