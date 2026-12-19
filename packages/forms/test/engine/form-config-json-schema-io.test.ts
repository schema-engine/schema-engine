import * as z from 'zod/mini';
import { describe, expect, test } from 'vitest';
import { createFormEngine } from '@/engine/create-form-engine';
import { BaseFieldSchema } from '@/schemas/base-field';
import { anyValue } from '../lib/any-value';
import { generateFormConfigSchema, generateJSONSchemaCollection } from '@/json-schema';

const pipedSchema = z.pipe(
	z.extend(BaseFieldSchema, { $type: z.literal('piped'), length: z._default(z.number(), 6) }),
	z.transform((config) => ({ ...config, normalized: true })),
);

const engine = createFormEngine({
	elements: [
		{
			$type: 'piped',
			kind: 'input',
			value: anyValue,
			schema: pipedSchema,
			metadata: { name: 'Piped', category: 'input' },
			render: () => null,
		},
	],
});

describe('generateFormConfigSchema with an element that pipes a transform', () => {
	test('returns a schema without options', () => {
		const schema = generateFormConfigSchema(engine);

		expect(schema.$id).toBe('form-config-schema');
		expect(schema.$defs['element:piped']?.type).toBe('object');
	});

	test('describes the authored side, where a defaulted field is optional', () => {
		const schema = generateFormConfigSchema(engine);

		expect(schema.$defs['element:piped']?.required).not.toContain('length');
	});

	test('the schema collection and the form config schema default alike', () => {
		expect(() => generateJSONSchemaCollection(engine)).not.toThrow();
		expect(() => generateJSONSchemaCollection(engine, { io: 'output' })).toThrow(
			/Transforms cannot be represented/,
		);
	});

	test('output mode still throws, since a transform has no JSON Schema for its output', () => {
		expect(() => generateFormConfigSchema(engine, { io: 'output' })).toThrow(/Transforms cannot be represented/);
	});
});
