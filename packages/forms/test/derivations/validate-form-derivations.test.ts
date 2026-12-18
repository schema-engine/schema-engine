import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import * as z from 'zod/mini';
import { standardSchema } from '@schema-engine/registry';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { createFormEngine } from '@/engine/create-form-engine';
import { engineSupport } from '@/derivations/engine-support';
import { logger } from '@/lib/logger';
import { age, documentElements, engine, form, issuesOf, salary, useFreshFormId, yearsLeft } from './document-engine';
import { yearsToRetirement } from './fixtures';

const insured = {
	$type: 'insured-sum',
	id: 'insured',
	inputs: { salary: 'salary', years: { $from: 'years-left' } },
};

let warn: MockInstance<typeof logger.warn>;
beforeEach(() => {
	useFreshFormId();
	warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
});
const warned = (about: string): string[] =>
	warn.mock.calls.map(([message]) => message).filter((message) => message.includes(about));

afterEach(() => {
	warn.mockRestore();
});

/** The issues of a strict check without the one for a derivation nothing in these documents reads, which they are not about. */
const withoutUnread = <T extends { code?: string }>(issues: T[]): T[] =>
	issues.filter((issue) => issue.code !== 'forms/unread-derivation');

describe('the derivations of a form document', () => {
	test('a document that wires two derivations in a chain is valid and normalized with them', () => {
		const result = engine.safeValidateForm(form([yearsLeft, insured]));
		expect(result).toMatchObject({ success: true });
		const data = result.success ? result.data : undefined;
		expect(data?.derivations).toEqual([yearsLeft, insured]);
	});

	test('a form without derivations is unchanged', () => {
		const result = engine.safeValidateForm(form(undefined));
		expect(result.success && 'derivations' in result.data).toBe(false);
	});

	test('derivations that is not a list is an envelope issue', () => {
		expect(issuesOf(form({ id: 'x' }))).toMatchObject([{ path: ['derivations'] }]);
	});

	test('a malformed entry is that entry issue and does not stop the checks of the elements', () => {
		const issues = issuesOf(
			form(
				[42, { id: 'x' }, { $type: 'nope', id: 'y', inputs: {} }],
				[age, { $type: 'number', name: 'bad name', min: 'x' }],
			),
		);
		expect(issues.map(({ path, code }) => [path, code])).toEqual(
			expect.arrayContaining([
				[['derivations', 0], 'registry/not-an-object'],
				[['derivations', 1, '$type'], 'registry/missing-type'],
				[['derivations', 2, '$type'], 'registry/unregistered-type'],
			]),
		);
		expect(issues.some(({ path }) => path[0] === 'steps')).toBe(true);
	});

	test('an unregistered $type says where to register it', () => {
		const [issue] = issuesOf(form([{ $type: 'nope', id: 'y', inputs: {} }]));
		expect(issue?.message).toContain('createFormEngine({ derivations: [...] })');
	});

	test('a form that lists none and binds none has nothing to check, and one that lists some is checked once', () => {
		const check = vi.spyOn(engineSupport, 'check');
		try {
			expect(issuesOf(form(undefined))).toEqual([]);
			expect(issuesOf(form([]))).toEqual([]);
			expect(check.mock.results.map(({ value }) => value.unchecked.size)).toEqual([0, 0]);
			check.mockClear();
			issuesOf(form([yearsLeft]));
			expect(check).toHaveBeenCalledTimes(1);
		} finally {
			check.mockRestore();
		}
	});

	test('an engine with no derivation refuses every entry, whatever it is, at its own path, without the derivation code', () => {
		const bare = createFormEngine({});
		const result = bare.safeValidateForm({
			id: 'bare',
			derivations: [42, { id: 'x' }, { $type: 'years-to-retirement', id: 'y', inputs: {} }],
			steps: [{ id: 'one', title: 'One', elements: [] }],
		});
		expect(result.success ? [] : result.issues.map(({ path, code }) => [path, code])).toEqual([
			[['derivations', 0], 'registry/not-an-object'],
			[['derivations', 1, '$type'], 'registry/missing-type'],
			[['derivations', 2, '$type'], 'registry/unregistered-type'],
		]);
		expect(result.success ? '' : result.issues[2]?.message).toContain('createFormEngine({ derivations: [...] })');
	});

	test('an entry needs a non-empty id and inputs, each at its own key', () => {
		const issues = issuesOf(
			form([
				{ $type: 'years-to-retirement', retirementAge: 65 },
				{ ...yearsLeft, id: '' },
			]),
		);
		expect(issues.map(({ path }) => path)).toEqual([
			['derivations', 0, 'id'],
			['derivations', 0, 'inputs'],
			['derivations', 1, 'id'],
		]);
	});

	test('the own keys of the entry are checked by the registration schema, at the key', () => {
		const issues = issuesOf(form([{ ...yearsLeft, retirementAge: 'late', surprise: 1 }]));
		expect(issues.map(({ path }) => path)).toEqual([
			['derivations', 0, 'retirementAge'],
			['derivations', 0, 'surprise'],
		]);
	});

	test('inputs takes a field path or a reference, and a malformed source is an issue at that input', () => {
		const issues = issuesOf(
			form([
				{ ...yearsLeft, inputs: { age: 3 } },
				{ ...yearsLeft, id: 'b', inputs: { age: { $from: 4 } } },
			]),
		);
		expect(issues.map(({ path }) => path.slice(0, 4))).toEqual([
			['derivations', 0, 'inputs', 'age'],
			['derivations', 1, 'inputs', 'age'],
		]);
	});

	test('debounce takes the engine debounce, and a bad one is an issue at it', () => {
		expect(engine.safeValidateForm(form([{ ...yearsLeft, debounce: 300 }])).success).toBe(true);
		expect(engine.safeValidateForm(form([{ ...yearsLeft, debounce: { wait: 100, maxWait: 500 } }])).success).toBe(
			true,
		);
		expect(issuesOf(form([{ ...yearsLeft, debounce: -1 }])).map(({ path }) => path)).toEqual([
			['derivations', 0, 'debounce'],
		]);
	});

	test('a repeated id is registry/duplicate-identity at the later id, naming the first', () => {
		const [issue, ...rest] = issuesOf(form([yearsLeft, { ...yearsLeft, inputs: { age: 'age' } }]));
		expect(rest).toEqual([]);
		expect(issue).toMatchObject({ code: 'registry/duplicate-identity', path: ['derivations', 1, 'id'] });
		expect(issue?.message).toContain('derivations[0].id');
	});

	test('derivation ids are their own space, apart from action ids', () => {
		const result = engine.safeValidateForm(form([yearsLeft], [age], { actions: [] }));
		expect(result.success).toBe(true);
	});
});

describe('a reference to a derivation that does not exist', () => {
	test('is forms/unknown-derivation at the $from of the input', () => {
		const issues = issuesOf(
			form([yearsLeft, { ...insured, inputs: { salary: 'salary', years: { $from: 'years-lft' } } }]),
		);
		expect(issues).toEqual([
			{
				path: ['derivations', 1, 'inputs', 'years', '$from'],
				message: expect.stringContaining("'years-lft'"),
				code: 'forms/unknown-derivation',
				params: { id: 'years-lft' },
			},
		]);
	});

	test('is refused wherever it is, before any other check of that input', () => {
		const issues = issuesOf(
			form([{ ...insured, inputs: { salary: 'salary', years: { $from: 'ghost', path: 'a' } } }]),
		);
		expect(issues.map(({ code }) => code)).toEqual(['forms/unknown-derivation']);
	});
});

describe('the input names of a derivation', () => {
	test('a missing name is an issue at inputs, naming it', () => {
		const issues = issuesOf(form([{ ...insured, inputs: { salary: 'salary' } }, yearsLeft]));
		expect(issues).toEqual([
			{
				path: ['derivations', 0, 'inputs'],
				message: expect.stringContaining("'years'"),
				code: 'forms/derivation-inputs',
				params: { derivation: 'insured', name: 'years', reason: 'missing', declared: ['salary', 'years'] },
			},
		]);
	});

	test('an extra name is an issue at that name', () => {
		const issues = issuesOf(form([{ ...yearsLeft, inputs: { age: 'age', shoe: 'salary' } }]));
		expect(issues).toEqual([
			{
				path: ['derivations', 0, 'inputs', 'shoe'],
				message: expect.stringContaining("'shoe'"),
				code: 'forms/derivation-inputs',
				params: { derivation: 'years-left', name: 'shoe', reason: 'extra', declared: ['age'] },
			},
		]);
	});

	test('a registration whose input schema has no JSON Schema is not checked for names', () => {
		const opaque = {
			...yearsLeft,
			$type: 'opaque',
			inputs: { anything: 'age' },
		};
		const withOpaque = engine.extend({
			derivations: [
				{
					...engine.derivations.get('years-to-retirement')!,
					$type: 'opaque',
					input: standardSchema((value) => ({ value })),
				},
			],
		});
		expect(withOpaque.safeValidateForm(form([opaque])).success).toBe(true);
	});
});

describe('the source of an input that names no field', () => {
	const ghost = { ...yearsLeft, inputs: { age: 'agee' } };

	test('is a warning by default, logged once however often the form is checked', () => {
		expect(issuesOf(form([ghost]))).toEqual([]);
		expect(issuesOf(form([ghost]))).toEqual([]);
		const [message, ...more] = warned('derivations[0].inputs.age');
		expect(more).toEqual([]);
		expect(message).toContain("'agee'");
	});

	test('is an issue under strict, at the input', () => {
		const issues = withoutUnread(issuesOf(form([ghost]), { strict: true }));
		expect(issues).toEqual([
			{
				path: ['derivations', 0, 'inputs', 'age'],
				message: expect.stringContaining("'agee'"),
				code: 'forms/unknown-derivation-source',
				params: { derivation: 'years-left', input: 'age', field: 'agee' },
			},
		]);
		expect(warned('inputs.age')).toEqual([]);
	});

	test('is carried by the strict check of a form the engine already normalized', () => {
		const normalized = engine.validateForm(form([ghost]));
		expect(engine.safeValidateForm(normalized).success).toBe(true);
		const strict = engine.safeValidateForm(normalized, { strict: true });
		expect(withoutUnread(strict.success ? [] : strict.issues)).toMatchObject([
			{ path: ['derivations', 0, 'inputs', 'age'], code: 'forms/unknown-derivation-source' },
		]);
	});

	test('a root-anchored and a dotted source resolve from the root', () => {
		const nested = [{ $type: 'fieldSet', name: 'income', elements: [{ $type: 'number', name: 'salary' }] }, age];
		const derivations = [
			{ ...yearsLeft, inputs: { age: '$.age' } },
			{ ...insured, inputs: { salary: 'income.salary', years: { $from: 'years-left' } } },
		];
		expect(withoutUnread(issuesOf(form(derivations, nested), { strict: true }))).toEqual([]);
	});
});

describe('the kind of value a source holds', () => {
	test('a text field feeding a number input is forms/derivation-input-kind at the input', () => {
		const text = { $type: 'input', name: 'age', label: 'Age' };
		expect(issuesOf(form([yearsLeft], [text]))).toEqual([
			{
				path: ['derivations', 0, 'inputs', 'age'],
				message: expect.stringContaining("'age'"),
				code: 'forms/derivation-input-kind',
				params: {
					derivation: 'years-left',
					input: 'age',
					field: 'age',
					fieldTypes: ['string'],
					expected: ['number'],
				},
			},
		]);
	});

	test('a number field feeding a number input is fine, and so is a derivation feeding one', () => {
		expect(issuesOf(form([yearsLeft, insured]))).toEqual([]);
	});

	test('a field that holds a list feeding a number input is refused', () => {
		const list = { $type: 'checkbox', name: 'age' };
		expect(issuesOf(form([yearsLeft], [list])).map(({ code }) => code)).toEqual(['forms/derivation-input-kind']);
	});

	test('a select that holds text is refused for a number input too', () => {
		const unknownKind = { $type: 'select', name: 'age', options: [{ value: 'a', label: 'A' }] };
		expect(issuesOf(form([yearsLeft], [unknownKind])).map(({ code }) => code)).toEqual([
			'forms/derivation-input-kind',
		]);
	});
});

const reader = (path: string) => ({
	$type: 'insured-sum',
	id: 'reader',
	inputs: { salary: 'salary', years: { $from: 'projection', path } },
});

describe('the path of a reference', () => {
	const projectionEntry = { $type: 'projection', id: 'projection', inputs: { salary: 'salary' } };

	test('a path that names a member of the output is accepted, nested and not', () => {
		expect(issuesOf(form([projectionEntry, reader('monthly')]))).toEqual([]);
		expect(issuesOf(form([projectionEntry, reader('peak.capital')]))).toEqual([]);
	});

	test('a path that names no member is forms/derivation-path at the path', () => {
		expect(issuesOf(form([projectionEntry, reader('peak.depth')]))).toEqual([
			{
				path: ['derivations', 1, 'inputs', 'years', 'path'],
				message: expect.stringContaining("'peak.depth'"),
				code: 'forms/derivation-path',
				params: { derivation: 'reader', from: 'projection', path: 'peak.depth' },
			},
		]);
	});

	test('a path into an answer that is not an object is refused, and a path into a derivation with no JSON Schema is not checked', () => {
		const flat = { $type: 'years-to-retirement', id: 'flat', retirementAge: 65, inputs: { age: 'age' } };
		const issues = issuesOf(
			form([flat, { ...reader('x'), inputs: { salary: 'salary', years: { $from: 'flat', path: 'x' } } }]),
		);
		expect(issues.map(({ code }) => code)).toEqual(['forms/derivation-path']);
	});
});

describe('an input inside an array row', () => {
	const rows = {
		$type: 'arrayElements',
		name: 'contacts',
		elements: [{ $type: 'number', name: 'age' }],
	};

	test('is forms/derivation-row at the input, whether it is written with a row index or without', () => {
		for (const source of ['contacts.age', 'contacts.0.age']) {
			expect(issuesOf(form([{ ...yearsLeft, inputs: { age: source } }], [rows]))).toEqual([
				{
					path: ['derivations', 0, 'inputs', 'age'],
					message: expect.stringContaining(source),
					code: 'forms/derivation-row',
					params: { derivation: 'years-left', input: 'age', field: source },
				},
			]);
		}
	});

	test('the list itself is not a row member', () => {
		const list = { $type: 'arrayElements', name: 'ages', elements: [{ $type: 'number' }] };
		expect(
			issuesOf(form([{ ...yearsLeft, inputs: { age: 'ages' } }], [list])).map(({ code }) => code),
		).not.toContain('forms/derivation-row');
	});
});

describe('a derivation nothing reads', () => {
	test('is a warning, never an issue, and one that another derivation reads is not warned of', () => {
		expect(issuesOf(form([yearsLeft, insured]))).toEqual([]);
		expect(warned("Derivation 'insured'")).toHaveLength(1);
		expect(warned("Derivation 'years-left'")).toEqual([]);
	});
});

describe('a cycle of derivations', () => {
	const years = { ...yearsLeft, inputs: { age: 'age' } };

	test('through the default of a field is forms/derivation-cycle at the input that closes it', () => {
		const bound = { $type: 'number', name: 'age', defaultValue: { $from: 'years-left' } };
		expect(issuesOf(form([years], [bound]))).toEqual([
			{
				path: ['derivations', 0, 'inputs', 'age'],
				message: expect.stringContaining('years-left -> field age -> years-left'),
				code: 'forms/derivation-cycle',
				params: { cycle: [{ derivation: 'years-left' }, { field: 'age' }] },
			},
		]);
	});

	test('through another derivation is reported once, at the earlier of the two', () => {
		const first = { ...insured, id: 'a', inputs: { salary: 'salary', years: { $from: 'b' } } };
		const second = { ...insured, id: 'b', inputs: { salary: 'salary', years: { $from: 'a' } } };
		const issues = issuesOf(form([first, second]));
		expect(issues).toEqual([
			{
				path: ['derivations', 0, 'inputs', 'years'],
				message: expect.stringContaining('a -> b -> a'),
				code: 'forms/derivation-cycle',
				params: { cycle: [{ derivation: 'a' }, { derivation: 'b' }] },
			},
		]);
	});

	test('through itself is a cycle of one', () => {
		const self = { ...insured, id: 'a', inputs: { salary: 'salary', years: { $from: 'a' } } };
		expect(issuesOf(form([self])).map(({ code, params }) => [code, params])).toEqual([
			['forms/derivation-cycle', { cycle: [{ derivation: 'a' }] }],
		]);
	});

	test('through a constraint is refused, with the cycle in params', () => {
		const shown = {
			$type: 'number',
			name: 'salary',
			constraints: [{ $type: 'show', field: 'age', operator: 'equals', value: 1 }],
		};
		const bound = { $type: 'number', name: 'age', defaultValue: { $from: 'years-left' } };
		const issues = issuesOf(form([{ ...years, inputs: { age: 'salary' } }], [shown, bound]));
		expect(issues).toHaveLength(1);
		expect(issues[0]).toMatchObject({
			path: ['derivations', 0, 'inputs', 'age'],
			code: 'forms/derivation-cycle',
			params: { cycle: [{ derivation: 'years-left' }, { field: 'salary' }, { field: 'age' }] },
		});
	});

	test('through a field in another place of the form is found wherever the document puts it', () => {
		const config = {
			id: 'stepped',
			derivations: [{ ...years, inputs: { age: 'salary' } }],
			steps: [{ id: 'one', title: 'One', elements: [age, { ...salary, defaultValue: { $from: 'years-left' } }] }],
		};
		expect(issuesOf(config).map(({ code }) => code)).toEqual(['forms/derivation-cycle']);
	});

	test('a chain that ends in a field is no cycle', () => {
		expect(issuesOf(form([yearsLeft, insured]))).toEqual([]);
	});
});

describe('an input that reads the root of the form', () => {
	test.each([false, true])('is forms/derivation-empty-source at the input, with strict %s', (strict) => {
		expect(withoutUnread(issuesOf(form([{ ...yearsLeft, inputs: { age: '$.' } }]), { strict }))).toEqual([
			{
				path: ['derivations', 0, 'inputs', 'age'],
				message: expect.stringContaining('names no field'),
				code: 'forms/derivation-empty-source',
				params: { derivation: 'years-left', input: 'age', field: '$.' },
			},
		]);
	});

	test('is not a warning about an unknown field, which would let the form through', () => {
		issuesOf(form([{ ...yearsLeft, inputs: { age: '$.' } }]));
		expect(warned('declares no field')).toEqual([]);
	});
});

describe('a field whose value schema allows any value', () => {
	const anything = defineInput({
		$type: 'anything',
		schema: z.extend(BaseFieldSchema, { $type: z.literal('anything') }),
		metadata: { name: 'Anything', category: 'input' },
		value: () => z.unknown(),
		render: () => null,
	});
	const open = createFormEngine({
		elements: [...documentElements, anything],
		derivations: [yearsToRetirement],
	});

	test('feeding a number input is not refused, since the kind of what it holds is not known until run time', () => {
		const result = open.safeValidateForm(form([yearsLeft], [{ $type: 'anything', name: 'age' }]));
		expect(result.success ? [] : result.issues).toEqual([]);
	});
});
