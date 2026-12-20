import { describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import type { SchemaObject } from 'ajv';
import { RegistryError } from '@schema-engine/registry';
import { type } from 'arktype';
import * as v from 'valibot';
import { logger } from '@/lib/logger';
import { SelectElementContract, SelectFieldConfigSchema } from '@/default-elements';
import { createFormEngine } from '@/engine/create-form-engine';
import { BaseStaticSchema } from '@/schemas/base-field';
import { defineStatic } from '@/types';
import { compileDocument } from '../lib/compile-json-schema';
import { chart, figure, uid } from './elements';
import { documentElements } from '../derivations/document-engine';
import { projection, yearsToRetirement } from '../derivations/fixtures';
import { generateFormConfigSchema } from '@/json-schema';

const schema = z.extend(BaseStaticSchema, {
	$type: z.literal('note'),
	text: z.string(),
	size: z.optional(z.number()),
	derived: z.optional(z.string()),
});

const note = (bindable: readonly string[]) => () =>
	createFormEngine({
		elements: [
			{
				$type: 'note',
				kind: 'static',
				metadata: { name: 'Note', category: 'content' },
				schema,
				bindable,
				render: () => null,
			},
		],
	});

describe('a bindable key is checked when an engine is built', () => {
	test('an optional key and a defaulted key are accepted', () => {
		expect(() => createFormEngine({ elements: [chart, figure], derivations: [projection] })).not.toThrow();
	});

	test.each(['text', 'colour'])(
		'the key %s, which the schema requires or does not declare, is not bindable and builds',
		(key) => {
			expect(note([key])).not.toThrow();
		},
	);

	test.each(['$type', 'elements', 'appearance', 'derived', 'defaultValue'])(
		'the key %s, which the engine or render owns, is refused',
		(key) => {
			expect(note([key])).toThrow(RegistryError);
			expect(note([key])).toThrow(
				expect.objectContaining({ code: 'invalid-bindable', kind: 'Element', $type: 'note', key }),
			);
		},
	);

	test('a registration written without defineStatic or defineInput is refused the same way, and with no derivation registered', () => {
		const plain = { ...chart, $type: 'plain', bindable: ['derived'] };
		expect(() => createFormEngine({ elements: [plain as never] })).toThrow(
			expect.objectContaining({ code: 'invalid-bindable', $type: 'plain', key: 'derived' }),
		);
	});

	test('a schema that is not a Zod object cannot say which keys it requires, so it is not checked', () => {
		const opaque = {
			$type: 'opaque',
			kind: 'static',
			metadata: { name: 'Opaque', category: 'content' },
			schema: { '~standard': { version: 1, vendor: 'test', validate: (value: unknown) => ({ value }) } },
			bindable: ['anything'],
			render: () => null,
		};
		expect(() => createFormEngine({ elements: [opaque as never] })).not.toThrow();
	});
});

const SelectOptions = z.array(z.strictObject({ value: z.string(), label: z.string() }));

describe.each([
	['requires it', z.extend(SelectFieldConfigSchema, { options: SelectOptions }), 'required', 'requires `options`'],
	['has no such key', z.omit(SelectFieldConfigSchema, { options: true }), 'missing', 'has no key `options`'],
])('a contract spread with a schema that %s', (_, own, reason, words) => {
	const select = { ...SelectElementContract, schema: own, render: () => null };
	const build = () =>
		createFormEngine({
			elements: [...documentElements.filter(({ $type }) => $type !== 'select'), select as never],
			derivations: [projection],
		});
	const chosen = (extra: object) => document([{ $type: 'select', name: 'plan', label: 'Plan', ...extra }]);
	const literal = reason === 'missing' ? {} : { options: [{ value: 'a', label: 'A' }] };
	const bound = { options: { $from: 'projection', path: 'series' } };
	const refusal = {
		success: false,
		issues: [
			{
				path: ['steps', 0, 'elements', 1, 'options'],
				code: 'forms/unbindable-key',
				params: { type: 'select', key: 'options', reason },
				message: expect.stringContaining(`the schema of \`select\` ${words}`),
			},
		],
	};

	test('builds an engine, which validates a form that writes it as its schema asks', () => {
		expect(build().safeValidateForm(chosen(literal)).success).toBe(true);
	});

	test('refuses a form that binds the key, at the key and once, with the reason', () => {
		expect(build().safeValidateForm(chosen(bound))).toMatchObject(refusal);
	});

	test('keeps the reason in an engine extended from it', () => {
		expect(build().extend().safeValidateForm(chosen(bound))).toMatchObject(refusal);
		expect(
			build()
				.extend({ elements: [figure] })
				.safeValidateForm(chosen(bound)),
		).toMatchObject(refusal);
	});

	test('keeps the reason when derivations are registered by extend', () => {
		const plain = createFormEngine({ elements: [...documentElements, select as never] });
		expect(plain.extend({ derivations: [projection] }).safeValidateForm(chosen(bound))).toMatchObject(refusal);
	});

	test('exports no reference at the key', () => {
		const json = generateFormConfigSchema(build(), { target: 'draft-2020-12' });
		const accepts = compileDocument(json as unknown as SchemaObject, 'draft-2020-12');
		expect(accepts(chosen(literal))).toBe(true);
		expect(accepts(chosen(bound))).toBe(false);
	});
});

const engine = createFormEngine({
	elements: [...documentElements, chart, figure],
	derivations: [yearsToRetirement, projection],
});

const document = (elements: unknown[]) => ({
	id: 'bound',
	derivations: [{ $type: 'projection', id: 'projection', inputs: { salary: 'salary' } }],
	steps: [
		{ id: 'quote', title: 'Quote', elements: [{ $type: 'number', name: 'salary', label: 'Salary' }, ...elements] },
	],
});

describe('the authored shape of a bindable key', () => {
	test('accepts a reference, with or without a path, and keeps it in the normalized element', () => {
		const result = engine.safeValidateForm(
			document([
				{ $type: 'chart', id: uid(), data: { $from: 'projection' } },
				{ $type: 'figure', id: uid(), label: 'Monthly', value: { $from: 'projection', path: 'monthly' } },
			]),
		);
		expect(result.success).toBe(true);
		if (!result.success) return;
		const [, bound, other] = result.data.steps[0]!.elements;
		expect(bound).toMatchObject({ $type: 'chart', data: { $from: 'projection' } });
		expect(other).toMatchObject({ $type: 'figure', value: { $from: 'projection', path: 'monthly' } });
	});

	test('still accepts a literal', () => {
		const result = engine.safeValidateForm(
			document([
				{ $type: 'chart', id: uid(), data: [{ year: 1, capital: 2 }] },
				{ $type: 'figure', id: uid(), label: 'x', value: 3 },
			]),
		);
		expect(result.success).toBe(true);
	});

	test('refuses a value that is neither a literal nor a reference, at the key', () => {
		const result = engine.safeValidateForm(document([{ $type: 'chart', id: uid(), data: 'nope' }]));
		expect(result).toMatchObject({ success: false, issues: [{ path: ['steps', 0, 'elements', 1, 'data'] }] });
	});

	test('refuses a misspelled reference key, at that key', () => {
		const result = engine.safeValidateForm(
			document([{ $type: 'chart', id: uid(), data: { $from: 'projection', pat: 'x' } }]),
		);
		expect(result.success).toBe(false);
	});

	test('refuses a reference at a key that is not bindable', () => {
		const result = engine.safeValidateForm(
			document([{ $type: 'chart', id: uid(), emptyText: { $from: 'projection' }, data: [] }]),
		);
		expect(result).toMatchObject({ success: false, issues: [{ path: ['steps', 0, 'elements', 1, 'emptyText'] }] });
	});

	test('validates the rest of the element while a key is bound', () => {
		const result = engine.safeValidateForm(
			document([{ $type: 'figure', id: uid(), value: { $from: 'projection' } }]),
		);
		expect(result).toMatchObject({ success: false, issues: [{ path: ['steps', 0, 'elements', 1, 'label'] }] });
	});
});

describe('the JSON Schema of a bindable key', () => {
	const json = generateFormConfigSchema(engine, { target: 'draft-2020-12' });
	const accepts = compileDocument(json as unknown as SchemaObject, 'draft-2020-12');

	test('lists the literal and the reference as anyOf at the key', () => {
		const text = JSON.stringify(json);
		expect(text).toContain('"$from"');
		const chartSchema = findByType(json, 'chart');
		expect(chartSchema).toBeDefined();
		const data = (chartSchema as { properties: Record<string, { anyOf?: unknown[] }> }).properties.data;
		expect(data?.anyOf).toHaveLength(2);
		expect(JSON.stringify(data?.anyOf)).toContain('"$from"');
	});

	test('accepts a reference at the key and refuses one at a key that is not bindable', () => {
		const withData = document([{ $type: 'chart', id: uid(), data: { $from: 'projection' } }]);
		const elsewhere = document([{ $type: 'chart', id: uid(), emptyText: { $from: 'projection' } }]);
		expect(accepts(withData)).toBe(true);
		expect(accepts(elsewhere)).toBe(false);
	});
});

describe('the JSON Schema of a bindable key of a schema from another library', () => {
	const ark = defineStatic({
		$type: 'gauge-ark',
		metadata: { name: 'Gauge', category: 'content' },
		schema: type({ $type: "'gauge-ark'", 'data?': 'number[]', 'label?': 'string' }),
		bindable: ['data'],
		render: () => null,
	});
	const handWritten = {
		$type: 'gauge-hand',
		kind: 'static',
		metadata: { name: 'Gauge', category: 'content' },
		schema: {
			'~standard': {
				version: 1,
				vendor: 'hand',
				validate: (value: unknown) => ({ value }),
				jsonSchema: {
					input: () => ({
						type: 'object',
						properties: {
							$type: { const: 'gauge-hand' },
							data: { type: 'array', items: { type: 'number' } },
						},
						required: ['$type'],
					}),
					output: () => ({
						type: 'object',
						properties: {
							$type: { const: 'gauge-hand' },
							data: { type: 'array', items: { type: 'number' } },
						},
						required: ['$type'],
					}),
				},
			},
		},
		bindable: ['data'],
		render: () => null,
	};
	const exported = createFormEngine({
		elements: [...documentElements, ark, handWritten as never],
		derivations: [projection],
	});
	const accepts = compileDocument(
		generateFormConfigSchema(exported, { target: 'draft-2020-12' }) as unknown as SchemaObject,
		'draft-2020-12',
	);

	test.each(['gauge-ark', 'gauge-hand'])(
		'%s lists the literal and the reference as anyOf, and accepts a reference',
		($type) => {
			const wrap = (data: unknown) => document([{ $type, id: uid(), data }]);
			expect(accepts(wrap({ $from: 'projection', path: 'series' }))).toBe(true);
			expect(accepts(wrap([1, 2]))).toBe(true);
			expect(accepts(wrap('nope'))).toBe(false);
			expect(accepts(document([{ $type, data: { $from: 'projection', pat: 'x' } }]))).toBe(false);
		},
	);

	test('still refuses a reference at a key that is not bindable', () => {
		expect(accepts(document([{ $type: 'gauge-ark', id: uid(), label: { $from: 'projection' } }]))).toBe(false);
	});

	test('a Zod schema that is piped into a transform is widened at its input', () => {
		const piped = defineStatic({
			$type: 'gauge-pipe',
			metadata: { name: 'Gauge', category: 'content' },
			schema: z.pipe(
				z.extend(BaseStaticSchema, { $type: z.literal('gauge-pipe'), data: z.optional(z.array(z.number())) }),
				z.transform((value) => value),
			),
			bindable: ['data'],
			render: () => null,
		});
		const own = createFormEngine({ elements: [...documentElements, piped], derivations: [projection] });
		const check = compileDocument(
			generateFormConfigSchema(own, { target: 'draft-2020-12' }) as unknown as SchemaObject,
			'draft-2020-12',
		);
		expect(check(document([{ $type: 'gauge-pipe', id: uid(), data: { $from: 'projection' } }]))).toBe(true);
		expect(check(document([{ $type: 'gauge-pipe', id: uid(), data: 'nope' }]))).toBe(false);
	});

	test('a Valibot schema, which exports no JSON Schema of its own, is listed by an open object that accepts a reference', () => {
		const gauge = defineStatic({
			$type: 'gauge-valibot',
			metadata: { name: 'Gauge', category: 'content' },
			schema: v.object({ $type: v.literal('gauge-valibot'), data: v.optional(v.array(v.number())) }),
			bindable: ['data'],
			render: () => null,
		});
		const valibot = createFormEngine({ elements: [...documentElements, gauge], derivations: [projection] });
		const check = compileDocument(
			generateFormConfigSchema(valibot, { target: 'draft-2020-12' }) as unknown as SchemaObject,
			'draft-2020-12',
		);
		expect(check(document([{ $type: 'gauge-valibot', id: uid(), data: { $from: 'projection' } }]))).toBe(true);
	});
});

describe('the JSON Schema of a bindable key that the library does not list', () => {
	const unlisted = {
		$type: 'gauge-unlisted',
		kind: 'static',
		metadata: { name: 'Gauge', category: 'content' },
		schema: {
			'~standard': {
				version: 1,
				vendor: 'hand',
				validate: (value: unknown) => ({ value }),
				jsonSchema: {
					input: () => ({ type: 'object', properties: { $type: { const: 'gauge-unlisted' } } }),
					output: () => ({ type: 'object', properties: { $type: { const: 'gauge-unlisted' } } }),
				},
			},
		},
		bindable: ['data'],
		render: () => null,
	};

	test('is warned of once for the element, by its $type, however often the schema is exported', () => {
		const warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
		const own = createFormEngine({ elements: [...documentElements, unlisted as never], derivations: [projection] });
		generateFormConfigSchema(own, { target: 'draft-2020-12' });
		generateFormConfigSchema(own, { target: 'draft-2020-12' });
		const about = warn.mock.calls
			.map(([message]) => message)
			.filter((message) => message.includes('gauge-unlisted'));
		warn.mockRestore();
		expect(about).toHaveLength(1);
		expect(about[0]).toContain("'data'");
	});
});

/** The schema of the element with `$type` `type` inside an exported form schema, wherever the export put it. */
function findByType(node: unknown, type: string): unknown {
	if (typeof node !== 'object' || node === null) return undefined;
	const record = node as Record<string, unknown>;
	const props = record.properties as Record<string, { const?: unknown }> | undefined;
	if (props?.$type?.const === type) return record;
	for (const child of Object.values(record)) {
		const found = findByType(child, type);
		if (found) return found;
	}
	return undefined;
}
