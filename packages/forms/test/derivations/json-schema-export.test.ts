import { describe, expect, test } from 'vitest';
import type { SchemaObject } from 'ajv';
import { NumberElementContract } from '@/default-elements';
import { createFormEngine } from '@/engine/create-form-engine';
import { compileDocument } from '../lib/compile-json-schema';
import { engine, form, age, salary, yearsLeft } from './document-engine';
import { generateFormConfigSchema } from '@/json-schema';

const insured = {
	$type: 'insured-sum',
	id: 'insured',
	rate: 2,
	inputs: { salary: 'salary', years: { $from: 'years-left' } },
};

const document = (derivations: unknown) => ({ ...form(undefined, [age, salary]), derivations });

describe.each(['draft-2020-12', 'draft-07'] as const)(
	'the JSON Schema of a form that lists derivations (%s)',
	(target) => {
		const accepts = compileDocument(
			generateFormConfigSchema(engine, { target }) as unknown as SchemaObject,
			target,
		);

		test('accepts a document that wires a chain', () => {
			expect(accepts(document([yearsLeft, insured]))).toBe(true);
		});

		test('accepts a reference with a path, and a debounce', () => {
			expect(
				accepts(
					document([
						yearsLeft,
						{
							...insured,
							debounce: 300,
							inputs: { ...insured.inputs, years: { $from: 'years-left', path: 'a.b' } },
						},
					]),
				),
			).toBe(true);
		});

		test('refuses an entry of a $type that is not registered', () => {
			expect(accepts(document([{ ...yearsLeft, $type: 'nope' }]))).toBe(false);
		});

		test('refuses an own key the registration does not declare, and one of the wrong kind', () => {
			expect(accepts(document([{ ...yearsLeft, surprise: 1 }]))).toBe(false);
			expect(accepts(document([{ ...yearsLeft, retirementAge: 'late' }]))).toBe(false);
		});

		test('refuses an entry without an id or without inputs, and an input that is neither a path nor a reference', () => {
			expect(accepts(document([{ ...yearsLeft, id: undefined }]))).toBe(false);
			expect(accepts(document([{ ...yearsLeft, inputs: undefined }]))).toBe(false);
			expect(accepts(document([{ ...yearsLeft, inputs: { age: 3 } }]))).toBe(false);
			expect(accepts(document([{ ...yearsLeft, inputs: { age: { $from: 4 } } }]))).toBe(false);
		});

		test('refuses derivations that is not a list', () => {
			expect(accepts(document({ id: 'x' }))).toBe(false);
		});
	},
);

describe('the JSON Schema of an engine with no derivation registered', () => {
	const bare = createFormEngine({
		elements: [{ ...NumberElementContract, render: () => null }],
	});
	const accepts = compileDocument(
		generateFormConfigSchema(bare, { target: 'draft-2020-12' }) as unknown as SchemaObject,
	);

	test('accepts a form without derivations, and one with an empty list, and no entry', () => {
		expect(accepts(form(undefined, [age]))).toBe(true);
		expect(accepts(form([], [age]))).toBe(true);
		expect(accepts(form([yearsLeft], [age]))).toBe(false);
	});
});
